import { DUEL_CLOSE } from '../api/duel';
import {
  REALTIME_PROTOCOL_VERSION,
  WS_CLOSE,
  WS_PING,
  WS_PING_INTERVAL_MS,
  type ClientMessage,
  type GameTicket,
  type ServerMessage,
} from '../api/realtime';

/**
 * A WebSocket to one of the Worker's Durable Objects (docs/realtime/PLAN.md §7): opening it with a
 * ticket, the `hello` handshake, keep-alive pings, automatic reconnects with backoff, and the server's
 * close codes. It knows nothing about the game: the session using it decides what a frame means.
 * Used for the solo game (default protocol) and for duel rooms (`DuelSession`, with its own protocol).
 */

/**
 * The subset of the WebSocket API used here (browsers and React Native both provide it). Handler
 * parameters are `any` so the platforms' own event types (`Event`, `MessageEvent`, `CloseEvent`, RN's
 * variants) are assignable; the channel only reads `data` and `code`.
 */
export interface WebSocketLike {
  readonly readyState: number;
  send(data: string): void;
  close(code?: number, reason?: string): void;
  /* eslint-disable @typescript-eslint/no-explicit-any */
  onopen: ((ev: any) => void) | null;
  onmessage: ((ev: any) => void) | null;
  onclose: ((ev: any) => void) | null;
  onerror: ((ev: any) => void) | null;
  /* eslint-enable @typescript-eslint/no-explicit-any */
}

export interface RealtimeDeps {
  /** Whether a new run should try the WebSocket (signed in, and not disabled). Checked per run. */
  enabled: () => boolean;
  getTicket: () => Promise<GameTicket>;
  /** Absolute `wss://…/api/games/ws?ticket=…` URL for a ticket. */
  url: (ticket: string) => string;
  createSocket: (url: string) => WebSocketLike;
}

/**
 * The guest game socket (`/api/games/guest-ws`): no ticket, no account. The run lives in the socket's
 * Durable Object; its `stateToken` (sent in `hello`) restores it on a reconnect.
 */
export interface GuestRealtimeDeps {
  /** Absolute `wss://…/api/games/guest-ws` URL. */
  url: () => string;
  createSocket: (url: string) => WebSocketLike;
}

/** The parts of `RealtimeDeps` the channel itself needs. */
export type ChannelDeps = Pick<RealtimeDeps, 'getTicket' | 'url' | 'createSocket'>;

/** Why the channel stopped for good. */
export type ChannelEnd =
  /** Another connection or device took over the player's run (close 4001). */
  | 'replaced'
  /** The account was deleted (close 4003). */
  | 'deleted'
  /** The server doesn't speak this protocol version (close 4400): use HTTP. */
  | 'unsupported'
  /** Could not (re)connect: use HTTP. */
  | 'failed'
  /** Duels: the player left the room (close 4010). */
  | 'left'
  /** Duels: the room doesn't exist (any more) or can't be joined (close 4404). */
  | 'room-closed';

/** What differs between the sockets: the first frame and the meaning of close codes. */
export interface ChannelProtocol<Out> {
  /** The first frame; a function is called on every connection attempt (e.g. to send the latest token). */
  hello: Out | (() => Out);
  /** A close code that means "stop", or null to reconnect. */
  endFor(code: number): ChannelEnd | null;
}

export interface ChannelHandlers<In = ServerMessage> {
  /** A frame after the handshake (replies and server pushes). */
  message(msg: In): void;
  /** The connection dropped; frames sent now are lost until `resync`. */
  reconnecting(): void;
  /** Reconnected: the `hello` reply (`view` snapshot or `idle`). Re-send whatever is unanswered. */
  resync(hello: In): void;
  /** Gave up, or the server said stop. Not called after `close()`. */
  ended(reason: ChannelEnd): void;
}

export interface ChannelTimers {
  setTimeout(fn: () => void, ms: number): unknown;
  clearTimeout(handle: unknown): void;
  setInterval(fn: () => void, ms: number): unknown;
  clearInterval(handle: unknown): void;
}

const OPEN = 1;
/** One attempt (ticket + open + hello reply) must finish within this, or it counts as failed. */
export const CONNECT_TIMEOUT_MS = 4_000;
/** Delays before each reconnect attempt; after the last one fails the channel ends with `failed`. */
export const RECONNECT_BACKOFF_MS = [0, 250, 1_000, 2_000, 5_000];
/**
 * Used instead after the server closed the socket for flooding (4008), or when the connection keeps
 * dropping (`FLAPPING_DROPS` within `FLAPPING_WINDOW_MS`): reconnecting at once would just repeat it.
 */
export const RECONNECT_SLOW_BACKOFF_MS = [2_000, 4_000, 8_000];
export const FLAPPING_DROPS = 3;
export const FLAPPING_WINDOW_MS = 60_000;

/**
 * Outgoing frames are paced by a token bucket: up to `SEND_BURST` at once, then `SEND_RATE_PER_S`.
 * The servers close a socket that sends more than their own (larger) budget, and a resync re-sends
 * every unanswered guess at once, so without pacing a reconnect could trip the limit again.
 */
export const SEND_BURST = 20;
export const SEND_RATE_PER_S = 15;

/** A ticket is reused for reconnects until this long before it expires. */
const TICKET_MARGIN_MS = 10_000;

const globalTimers = (): ChannelTimers => {
  const g = globalThis as unknown as ChannelTimers;
  return {
    setTimeout: (fn, ms) => g.setTimeout(fn, ms),
    clearTimeout: (h) => g.clearTimeout(h),
    setInterval: (fn, ms) => g.setInterval(fn, ms),
    clearInterval: (h) => g.clearInterval(h),
  };
};

type Phase = 'idle' | 'connecting' | 'open' | 'reconnecting' | 'suspended' | 'closed';

/** The solo game socket (`/api/games/ws`). */
export const GAME_CHANNEL_PROTOCOL: ChannelProtocol<ClientMessage> = {
  hello: { t: 'hello', v: REALTIME_PROTOCOL_VERSION },
  endFor: (code) => endFor(code),
};

/** A duel room socket (`/api/duels/CODE/ws`). */
export function duelChannelProtocol<Out>(hello: Out): ChannelProtocol<Out> {
  return {
    hello,
    endFor: (code) => {
      if (code === DUEL_CLOSE.LEFT) return 'left';
      if (code === DUEL_CLOSE.ROOM_CLOSED) return 'room-closed';
      return endFor(code);
    },
  };
}

export class RealtimeChannel<In extends { t: string } = ServerMessage, Out = ClientMessage> {
  private phase: Phase = 'idle';
  private socket: WebSocketLike | null = null;
  private ping: unknown = null;
  /** Bumped per connection attempt: events from older sockets are ignored. */
  private attemptId = 0;
  private readonly timers: ChannelTimers;
  /** The last ticket that opened a socket, reused by reconnects while it is still valid. */
  private ticket: { value: string; until: number } | null = null;
  /** When recent unexpected drops happened (to detect a flapping connection). */
  private drops: number[] = [];
  /** Send pacing (see `SEND_BURST`). */
  private tokens = SEND_BURST;
  private refilledAt = 0;
  private readonly queue: string[] = [];
  private drainTimer: unknown = null;

  private readonly protocol: ChannelProtocol<Out>;

  constructor(
    private readonly deps: ChannelDeps,
    private readonly handlers: ChannelHandlers<In>,
    timers?: ChannelTimers,
    protocol?: ChannelProtocol<Out>,
  ) {
    this.timers = timers ?? globalTimers();
    this.protocol = protocol ?? (GAME_CHANNEL_PROTOCOL as unknown as ChannelProtocol<Out>);
  }

  get isOpen(): boolean {
    return this.phase === 'open';
  }

  /** First connection. Resolves with the `hello` reply; rejects if it can't connect (use HTTP then). */
  async open(): Promise<In> {
    if (this.phase === 'closed') throw new Error('channel closed');
    this.phase = 'connecting';
    try {
      const hello = await this.attempt();
      this.phase = 'open';
      return hello;
    } catch (err) {
      this.teardown();
      this.phase = 'idle';
      throw err;
    }
  }

  /**
   * Sends a frame, or queues it behind earlier ones when the pace limit is reached (a queued frame is
   * lost if the socket drops first, exactly like one in flight). Returns false when not connected
   * (the caller re-sends on `resync`).
   */
  send(msg: Out): boolean {
    if (this.phase !== 'open' || !this.socket || this.socket.readyState !== OPEN) return false;
    this.queue.push(JSON.stringify(msg));
    this.drain();
    return true;
  }

  /** The app went to the background: disconnect quietly (sockets die there anyway). */
  suspend() {
    if (this.phase !== 'open' && this.phase !== 'reconnecting') return;
    this.phase = 'suspended';
    this.teardown();
  }

  /** Back in the foreground: reconnect and resync. */
  resume() {
    if (this.phase !== 'suspended') return;
    void this.reconnect();
  }

  /** Final: no more events. */
  close() {
    this.phase = 'closed';
    this.teardown();
  }

  // ---- internals ------------------------------------------------------------------------
  private async reconnect(slow = false): Promise<void> {
    this.phase = 'reconnecting';
    this.handlers.reconnecting();
    for (const delay of slow ? RECONNECT_SLOW_BACKOFF_MS : RECONNECT_BACKOFF_MS) {
      if (delay) await this.sleep(delay);
      if (this.phase !== 'reconnecting') return; // suspended or closed meanwhile
      try {
        const hello = await this.attempt();
        if (this.phase !== 'reconnecting') {
          this.teardown(); // suspended or closed while connecting
          return;
        }
        this.phase = 'open';
        this.handlers.resync(hello);
        return;
      } catch (err) {
        if (err instanceof ChannelEndError) return this.end(err.reason);
      }
    }
    this.end('failed');
  }

  /** Ticket → socket → open → hello → first reply. */
  private attempt(): Promise<In> {
    this.teardown();
    const id = ++this.attemptId;
    return new Promise<In>((resolve, reject) => {
      let settled = false;
      const timer = this.timers.setTimeout(() => finish(new Error('connect timeout')), CONNECT_TIMEOUT_MS);
      const finish = (err: Error | null, hello?: In) => {
        if (settled) return;
        settled = true;
        this.timers.clearTimeout(timer);
        if (err) {
          this.ticket = null; // it may be why the attempt failed: never retry with it
          if (this.attemptId === id) this.teardown();
          reject(err);
        } else resolve(hello!);
      };

      this.validTicket()
        .then((ticket) => {
          if (settled || this.attemptId !== id) return;
          const ws = this.deps.createSocket(this.deps.url(ticket));
          this.socket = ws;
          ws.onopen = () => {
            if (this.attemptId !== id) return;
            this.tokens = SEND_BURST - 1; // a new socket has a fresh server budget; `hello` uses one
            this.refilledAt = Date.now();
            try {
              const { hello } = this.protocol;
              ws.send(JSON.stringify(typeof hello === 'function' ? (hello as () => Out)() : hello));
            } catch (err) {
              finish(err instanceof Error ? err : new Error('send failed'));
            }
          };
          ws.onmessage = (ev: { data: unknown }) => {
            if (this.attemptId !== id) return;
            const msg = parse<In>(ev.data);
            if (!msg) return; // pong or garbage
            if (!settled) {
              this.startPing();
              finish(null, msg);
            } else this.handlers.message(msg);
          };
          ws.onclose = (ev: { code: number }) => {
            if (this.attemptId !== id) return;
            const end = this.protocol.endFor(ev.code);
            if (!settled) return finish(end ? new ChannelEndError(end) : new Error(`closed ${ev.code}`));
            this.onDrop(end, ev.code);
          };
          ws.onerror = () => {
            if (this.attemptId === id && !settled) finish(new Error('socket error'));
          };
        })
        .catch((err: unknown) => finish(err instanceof Error ? err : new Error('ticket failed')));
    });
  }

  /** A ticket that is still valid for a while, or a new one. */
  private async validTicket(): Promise<string> {
    const now = Date.now();
    if (this.ticket && this.ticket.until > now) return this.ticket.value;
    const { ticket, expiresIn } = await this.deps.getTicket();
    this.ticket = expiresIn > 0 ? { value: ticket, until: now + expiresIn * 1000 - TICKET_MARGIN_MS } : null;
    return ticket;
  }

  private onDrop(end: ChannelEnd | null, code: number) {
    this.stopPing();
    this.clearQueue();
    this.socket = null;
    if (this.phase !== 'open') return; // suspended/closed: expected
    if (end) return this.end(end);
    const now = Date.now();
    this.drops = [...this.drops.filter((t) => now - t < FLAPPING_WINDOW_MS), now];
    void this.reconnect(code === WS_CLOSE.RATE_LIMITED || this.drops.length >= FLAPPING_DROPS);
  }

  /** Sends queued frames while the pace allows, then waits for the next token. */
  private drain() {
    if (this.drainTimer !== null) return; // already waiting for a token
    const now = Date.now();
    this.tokens = Math.min(SEND_BURST, this.tokens + ((now - this.refilledAt) / 1000) * SEND_RATE_PER_S);
    this.refilledAt = now;
    while (this.queue.length && this.tokens >= 1) {
      const frame = this.queue.shift()!;
      this.tokens -= 1;
      try {
        if (this.socket?.readyState === OPEN) this.socket.send(frame);
      } catch {
        /* the close handler deals with it */
      }
    }
    if (!this.queue.length) return;
    const wait = Math.ceil(((1 - this.tokens) / SEND_RATE_PER_S) * 1000);
    this.drainTimer = this.timers.setTimeout(() => {
      this.drainTimer = null;
      this.drain();
    }, wait);
  }

  private clearQueue() {
    this.queue.length = 0;
    if (this.drainTimer !== null) this.timers.clearTimeout(this.drainTimer);
    this.drainTimer = null;
  }

  private end(reason: ChannelEnd) {
    if (this.phase === 'closed') return;
    this.phase = 'closed';
    this.teardown();
    this.handlers.ended(reason);
  }

  private startPing() {
    this.stopPing();
    this.ping = this.timers.setInterval(() => {
      try {
        if (this.socket?.readyState === OPEN) this.socket.send(WS_PING);
      } catch {
        /* the close handler deals with it */
      }
    }, WS_PING_INTERVAL_MS);
  }

  private stopPing() {
    if (this.ping !== null) this.timers.clearInterval(this.ping);
    this.ping = null;
  }

  private teardown() {
    this.stopPing();
    this.clearQueue();
    const ws = this.socket;
    this.socket = null;
    this.attemptId++;
    if (!ws) return;
    ws.onopen = ws.onmessage = ws.onerror = null;
    ws.onclose = null;
    try {
      ws.close(1000, 'bye');
    } catch {
      /* already closed */
    }
  }

  private sleep(ms: number) {
    return new Promise<void>((resolve) => this.timers.setTimeout(resolve, ms));
  }
}

class ChannelEndError extends Error {
  constructor(readonly reason: ChannelEnd) {
    super(reason);
  }
}

function endFor(code: number): ChannelEnd | null {
  switch (code) {
    case WS_CLOSE.REPLACED:
      return 'replaced';
    case WS_CLOSE.DELETED:
      return 'deleted';
    case WS_CLOSE.UNSUPPORTED:
      return 'unsupported';
    default:
      return null; // includes 4008 (rate limited): reconnect with backoff
  }
}

function parse<In extends { t: string }>(data: unknown): In | null {
  if (typeof data !== 'string' || !data.startsWith('{')) return null;
  try {
    const msg = JSON.parse(data) as In;
    return msg && typeof msg === 'object' && typeof msg.t === 'string' ? msg : null;
  } catch {
    return null;
  }
}

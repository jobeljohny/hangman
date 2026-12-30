import { ApiError } from '../api/client';
import type { ApiClient } from '../api/client';
import { REALTIME_PROTOCOL_VERSION, type ClientMessage, type ServerMessage } from '../api/realtime';
import type { GameRef, GameView } from '../api/types';
import type { GameEvent } from './events';
import {
  GAME_CHANNEL_PROTOCOL,
  RealtimeChannel,
  type ChannelDeps,
  type ChannelEnd,
  type ChannelProtocol,
  type ChannelTimers,
  type GuestRealtimeDeps,
  type RealtimeDeps,
} from './realtime-channel';
import { GUESSABLE_KEY } from './rules';
import { nextRunRef, requestRef, roundPoints } from './view';

/**
 * Framework-agnostic driver for one run. It is the client mirror of the server-authoritative game:
 * nothing here decides a guess. It sends requests in the right order, keeps the latest `GameView`,
 * and reports what happened as `GameEvent`s. Used by the web app (Angular adapter) and the mobile
 * app (React hook).
 *
 * Two transports (docs/realtime/PLAN.md):
 *  - **WebSocket**: signed-in players (when `realtime` is given and enabled) and guests (when
 *    `guestRealtime` is given). Guesses are sent at once, without waiting for earlier replies; the
 *    server answers them in order. It survives drops (reconnect + snapshot + resend; a guest's
 *    `hello` carries the latest `stateToken`) and falls back to HTTP for the rest of the run if it can't.
 *    One socket serves a whole visit, so a guess costs no HTTP request.
 *  - **HTTP** (fallback, older servers): guesses go out strictly one at a time, because a guest's
 *    `stateToken` chains from one response to the next.
 *
 * Ordering rules (both):
 *  - A new `start()`/`nextRound()` supersedes anything still in flight (stale responses are ignored).
 *  - No guesses while a round request or a timeout report is in flight (`busy`).
 *
 * Time: the session doesn't tick. It exposes the round's `deadline` (epoch ms); the UI renders the
 * countdown and calls `expire()` once `now >= deadline`. A wall-clock deadline also stays correct
 * while the app is backgrounded (JS timers pause there).
 */

export interface GameSessionDeps {
  api: Pick<ApiClient, 'startGame' | 'submitGuess' | 'reportTimeout' | 'nextRound'>;
  /** The signed-in game WebSocket. Omit to always use HTTP for signed-in runs. */
  realtime?: RealtimeDeps;
  /** The guest game WebSocket. Omit to play guest runs over HTTP. */
  guestRealtime?: GuestRealtimeDeps;
  /** Resolves when a new run may start (e.g. the auth session is restored). Defaults to immediately. */
  waitUntilReady?: () => Promise<void>;
  /** Defaults to `Date.now`. */
  now?: () => number;
  /** Defaults to `setTimeout`. Injected so tests don't wait. */
  sleep?: (ms: number) => Promise<void>;
  /** Timers for the WebSocket channel (tests). */
  timers?: ChannelTimers;
}

export type Transport = 'http' | 'ws';

export interface GameSnapshot {
  /** Latest server view; null until the first round has loaded. */
  readonly view: GameView | null;
  /** Keys sent but not answered yet (greyed out optimistically; never sent twice). */
  readonly pendingKeys: ReadonlySet<string>;
  /** A round request or timeout report is in flight: input is locked. */
  readonly busy: boolean;
  /** Points earned by the round that was just won. */
  readonly roundPoints: number;
  /** Unsaved guest run (it stays one even if the player signs in mid-run). */
  readonly isGuestRun: boolean;
  /** Epoch ms at which the local countdown reaches zero; null when no round is running. */
  readonly deadline: number | null;
  /** How the current run talks to the server. */
  readonly transport: Transport;
  /** The WebSocket dropped and is reconnecting (guesses are kept and re-sent). */
  readonly reconnecting: boolean;
}

const EMPTY_KEYS: ReadonlySet<string> = /* @__PURE__ */ new Set();

/**
 * A socket with no round in play and nothing in flight is disconnected after this long (result
 * screen, idle page, forgotten tab). The next command reconnects it, the same way as after the app
 * was in the background.
 */
export const IDLE_DISCONNECT_MS = 120_000;
/** After the WebSocket failed (couldn't connect, or gave up reconnecting), new runs use HTTP for this long. */
export const WS_RETRY_AFTER_MS = 5 * 60_000;

const defaultSleep = (ms: number) =>
  new Promise<void>((resolve) => {
    (globalThis as unknown as { setTimeout: (fn: () => void, ms: number) => unknown }).setTimeout(resolve, ms);
  });

const isActive = (view: GameView | null) => view?.status === 'active';

type ChannelKind = 'player' | 'guest';

/** Guest sockets need no ticket. */
const NO_TICKET = () => Promise.resolve({ ticket: '', expiresIn: 0 });

type RoundKind = 'start' | 'next' | 'timeout';

/** A round request (start/next/timeout) waiting for its WebSocket reply. */
interface PendingRequest {
  kind: RoundKind;
  msg: ClientMessage;
  resolve: (view: GameView) => void;
  reject: (err: unknown) => void;
  /** The view before the request, to recognise its effect in a post-reconnect snapshot. */
  before: GameView | null;
  /** The same request over HTTP, if the channel gives up. */
  fallback: () => Promise<GameView>;
}

/** Signals that the channel ended while a request was in flight and the session already handled it. */
class ChannelEndedError extends Error {}

export class GameSession {
  private readonly api: GameSessionDeps['api'];
  private readonly realtime: RealtimeDeps | undefined;
  private readonly guestRealtime: GuestRealtimeDeps | undefined;
  private readonly waitUntilReady: () => Promise<void>;
  private readonly now: () => number;
  private readonly sleep: (ms: number) => Promise<void>;
  private readonly timers: ChannelTimers | undefined;

  private snapshot: GameSnapshot = {
    view: null,
    pendingKeys: EMPTY_KEYS,
    busy: false,
    roundPoints: 0,
    isGuestRun: false,
    deadline: null,
    transport: 'http',
    reconnecting: false,
  };
  private ref: GameRef = {};
  /** Bumped by every start/next: responses from an older generation are ignored. */
  private generation = 0;
  private guessQueue: Promise<void> = Promise.resolve();
  private disposed = false;

  private channel: RealtimeChannel | null = null;
  private channelKind: ChannelKind | null = null;
  private rid = 0;
  private readonly requests = new Map<string, PendingRequest>();
  /** In-flight WebSocket guesses: rid → key. */
  private readonly guessRids = new Map<string, string>();
  /** The channel was suspended for inactivity (not by the app going to the background). */
  private idle = false;
  private idleTimer: unknown = null;
  /** Epoch ms before which new runs don't try the WebSocket (it just failed). */
  private wsRetryAt = 0;

  private readonly stateListeners = new Set<() => void>();
  private readonly eventListeners = new Set<(event: GameEvent) => void>();

  constructor(deps: GameSessionDeps) {
    this.api = deps.api;
    this.realtime = deps.realtime;
    this.guestRealtime = deps.guestRealtime;
    this.waitUntilReady = deps.waitUntilReady ?? (() => Promise.resolve());
    this.now = deps.now ?? Date.now;
    this.sleep = deps.sleep ?? defaultSleep;
    this.timers = deps.timers;
  }

  // ---- observation (shaped for React's useSyncExternalStore) -------------------------
  readonly getSnapshot = (): GameSnapshot => this.snapshot;

  readonly subscribe = (listener: () => void): (() => void) => {
    this.stateListeners.add(listener);
    return () => this.stateListeners.delete(listener);
  };

  onEvent(listener: (event: GameEvent) => void): () => void {
    this.eventListeners.add(listener);
    return () => this.eventListeners.delete(listener);
  }

  /** Stops emitting; in-flight responses are ignored; the WebSocket is closed. */
  dispose() {
    this.disposed = true;
    this.generation++;
    this.clearIdleTimer();
    this.closeChannel();
    this.stateListeners.clear();
    this.eventListeners.clear();
  }

  /**
   * App lifecycle (mobile `AppState`, web `visibilitychange`): sockets die in the background, so the
   * channel disconnects quietly and reconnects (with a fresh snapshot) when the app is back.
   */
  setForeground(active: boolean) {
    if (!this.channel) return;
    if (!active) this.channel.suspend();
    else if (!this.idle) this.channel.resume(); // an idle socket stays down until the next command
  }

  // ---- commands ---------------------------------------------------------------------
  /** Begins a brand new run. */
  start(): Promise<void> {
    this.ref = {};
    this.set({ view: null, pendingKeys: EMPTY_KEYS, busy: true, roundPoints: 0, isGuestRun: false, deadline: null });
    return this.requestRound(async () => {
      await this.waitUntilReady();
      const kind: ChannelKind | null = this.realtime?.enabled() ? 'player' : this.guestRealtime ? 'guest' : null;
      if (kind && this.now() >= this.wsRetryAt && (await this.ensureChannel(kind))) {
        try {
          return await this.wsRequest('start', { t: 'start' }, () => this.httpStart());
        } catch (err) {
          if (!(err instanceof ChannelEndedError)) throw err;
        }
      }
      return this.httpStart();
    });
  }

  /** Continues the run after a won round. */
  nextRound(): Promise<void> {
    this.wake();
    this.set({ busy: true });
    const ref = requestRef(this.ref);
    const http = () => this.api.nextRound(ref);
    return this.requestRound(() => (this.usingWs() ? this.wsRequest('next', { t: 'next' }, http) : http()));
  }

  /** Guesses a key (case-insensitive). Invalid, locked or duplicate presses are ignored. */
  guess(rawKey: string) {
    const key = rawKey.toLowerCase();
    const { view, busy, pendingKeys } = this.snapshot;
    if (!GUESSABLE_KEY.test(key) || !view || !isActive(view) || busy) return;

    if (view.guessedKeys.includes(key)) {
      // Repeats never cost a life; answer locally without a round-trip.
      const kind = view.wrongKeys.includes(key) ? 'repeat-wrong' : 'repeat-correct';
      this.emit({ type: 'feedback', feedback: { kind, key } });
      return;
    }
    if (pendingKeys.has(key)) return;
    this.setPending(key, true);
    this.wake();
    if (this.usingWs()) {
      this.wsGuess(key);
      return;
    }
    const generation = this.generation;
    this.guessQueue = this.guessQueue.then(() => this.sendGuess(key, generation));
  }

  /**
   * Reports that the local countdown ran out. Safe to call repeatedly (e.g. on every tick and on
   * app resume): it only acts once the deadline has passed and nothing else is in flight.
   */
  async expire(): Promise<void> {
    const { view, busy, deadline } = this.snapshot;
    if (!view || !isActive(view) || busy || deadline === null || this.now() < deadline) return;
    const generation = this.generation;
    this.wake();
    this.set({ busy: true, deadline: null });
    const http = () => this.api.reportTimeout(requestRef(this.ref));
    try {
      const result = await this.withTooEarlyRetry(() =>
        this.usingWs() ? this.wsRequest('timeout', { t: 'timeout' }, http) : http(),
      );
      if (generation !== this.generation) return;
      this.set({ busy: false });
      this.applyResult(result);
    } catch (err) {
      if (generation === this.generation) this.fail(err);
    }
  }

  // ---- HTTP -------------------------------------------------------------------------
  private httpStart(): Promise<GameView> {
    this.closeChannel();
    this.set({ transport: 'http', reconnecting: false });
    return this.api.startGame();
  }

  private async requestRound(load: () => Promise<GameView>): Promise<void> {
    const generation = ++this.generation;
    try {
      const view = await load();
      if (generation !== this.generation) return; // superseded (e.g. "play again" pressed twice)
      this.set({ busy: false, pendingKeys: EMPTY_KEYS });
      this.announceAchievements(view);
      this.apply(view);
      const seconds = view.timeLeft > 0 ? view.timeLeft : view.roundSeconds;
      this.set({ deadline: this.now() + seconds * 1000 });
    } catch (err) {
      if (generation === this.generation) this.fail(err);
    }
  }

  private async sendGuess(key: string, generation: number): Promise<void> {
    if (generation !== this.generation) return;
    if (!isActive(this.snapshot.view)) {
      this.setPending(key, false);
      return;
    }
    try {
      const view = await this.api.submitGuess(requestRef(this.ref), key);
      if (generation !== this.generation) return;
      this.onGuessView(key, view);
    } catch (err) {
      if (generation !== this.generation) return;
      this.onGuessError(key, err);
    }
  }

  private onGuessView(key: string, view: GameView) {
    this.setPending(key, false);
    this.applyResult(view, () => {
      if (view.outcome === 'correct' || view.outcome === 'wrong') {
        this.emit({ type: 'feedback', feedback: { kind: view.outcome, key } });
      } else if (view.outcome === 'repeat' && view.wrongKeys.includes(key)) {
        this.emit({ type: 'feedback', feedback: { kind: 'repeat-wrong', key } });
      }
    });
  }

  private onGuessError(key: string, err: unknown) {
    this.setPending(key, false);
    const body = err instanceof ApiError ? (err.body as Partial<GameView> | undefined) : undefined;
    if (err instanceof ApiError && err.code === 'ROUND_NOT_ACTIVE' && body?.status) {
      // The server already finished the round (e.g. its clock ran out first): render its verdict.
      this.applyResult(body as GameView);
      return;
    }
    this.fail(err);
  }

  /** The client clock may run slightly ahead of the server's; wait as instructed (up to 3 times). */
  private async withTooEarlyRetry(request: () => Promise<GameView>): Promise<GameView> {
    for (let attempt = 0; ; attempt++) {
      try {
        return await request();
      } catch (err) {
        if (!(err instanceof ApiError && err.code === 'TOO_EARLY') || attempt >= 3) throw err;
        const retryAfter = Number((err.body as { retryAfterMs?: unknown } | undefined)?.retryAfterMs);
        await this.sleep(Math.max(100, retryAfter || 500));
      }
    }
  }

  // ---- WebSocket --------------------------------------------------------------------
  private usingWs(): boolean {
    return this.snapshot.transport === 'ws' && this.channel !== null;
  }

  /** Opens the channel of this kind if needed. False = use HTTP for this run. */
  private async ensureChannel(kind: ChannelKind): Promise<boolean> {
    this.idle = false;
    if (this.channel?.isOpen && this.channelKind === kind) return true;
    this.closeChannel();
    let deps: ChannelDeps = this.realtime!;
    let protocol: ChannelProtocol<ClientMessage> | undefined;
    if (kind === 'guest') {
      const guest = this.guestRealtime!;
      deps = { getTicket: NO_TICKET, url: () => guest.url(), createSocket: (url) => guest.createSocket(url) };
      protocol = {
        // Read per attempt: a reconnect restores the run from its latest token.
        hello: () => {
          const token = this.ref.stateToken;
          return { t: 'hello', v: REALTIME_PROTOCOL_VERSION, ...(token ? { token } : {}) };
        },
        endFor: GAME_CHANNEL_PROTOCOL.endFor,
      };
    }
    const channel: RealtimeChannel = new RealtimeChannel(
      deps,
      {
        message: (msg) => this.channel === channel && this.onFrame(msg),
        reconnecting: () => this.channel === channel && this.set({ reconnecting: true }),
        resync: (hello) => this.channel === channel && this.onResync(hello),
        ended: (reason) => this.channel === channel && this.onChannelEnded(reason),
      },
      this.timers,
      protocol,
    );
    this.channel = channel;
    this.channelKind = kind;
    try {
      await channel.open(); // the hello reply is superseded by the start reply
      if (this.channel !== channel) return false;
      this.set({ transport: 'ws', reconnecting: false });
      this.armIdle();
      return true;
    } catch {
      if (this.channel === channel) this.channel = null;
      this.wsRetryAt = this.now() + WS_RETRY_AFTER_MS;
      return false;
    }
  }

  /** Reconnects a socket that was disconnected for inactivity. */
  private wake() {
    if (!this.idle) return;
    this.idle = false;
    this.channel?.resume();
  }

  /** (Re)starts the inactivity countdown; called on every command and every frame. */
  private armIdle() {
    this.clearIdleTimer();
    if (!this.channel || this.disposed) return;
    this.idleTimer = this.timer().setTimeout(() => {
      this.idleTimer = null;
      const busy = this.requests.size > 0 || this.guessRids.size > 0 || isActive(this.snapshot.view);
      if (busy) return this.armIdle();
      this.idle = true;
      this.channel?.suspend();
    }, IDLE_DISCONNECT_MS);
  }

  private clearIdleTimer() {
    if (this.idleTimer !== null) this.timer().clearTimeout(this.idleTimer);
    this.idleTimer = null;
  }

  private timer(): Pick<ChannelTimers, 'setTimeout' | 'clearTimeout'> {
    if (this.timers) return this.timers;
    const g = globalThis as unknown as ChannelTimers;
    return { setTimeout: (fn, ms) => g.setTimeout(fn, ms), clearTimeout: (h) => g.clearTimeout(h) };
  }

  private closeChannel() {
    this.clearIdleTimer();
    const channel = this.channel;
    this.channel = null;
    this.channelKind = null;
    channel?.close();
    this.guessRids.clear();
    for (const req of this.requests.values()) req.reject(new ChannelEndedError('closed'));
    this.requests.clear();
  }

  private nextRid(prefix: string) {
    return `${prefix}${++this.rid}`;
  }

  /** Sends a round request; resolves with its `view` reply, rejects with an `ApiError` on `error`. */
  private wsRequest(kind: RoundKind, msg: ClientMessage, fallback: () => Promise<GameView>): Promise<GameView> {
    this.armIdle();
    return new Promise<GameView>((resolve, reject) => {
      const rid = this.nextRid(kind[0]!);
      const full = { ...msg, rid } as ClientMessage;
      this.requests.set(rid, { kind, msg: full, resolve, reject, before: this.snapshot.view, fallback });
      this.channel?.send(full); // if it isn't open, onResync re-sends it
    });
  }

  private wsGuess(key: string) {
    this.armIdle();
    const rid = this.nextRid('g');
    this.guessRids.set(rid, key);
    this.channel?.send({ t: 'guess', key, rid }); // if it isn't open, onResync re-sends it
  }

  private onFrame(msg: ServerMessage) {
    this.armIdle();
    switch (msg.t) {
      case 'view': {
        if (msg.rid && this.requests.has(msg.rid)) {
          const req = this.requests.get(msg.rid)!;
          this.requests.delete(msg.rid);
          return req.resolve(msg.view);
        }
        if (msg.rid && this.guessRids.has(msg.rid)) {
          const key = this.guessRids.get(msg.rid)!;
          this.guessRids.delete(msg.rid);
          return this.onGuessView(key, msg.view);
        }
        if (!msg.rid) this.onPush(msg.view); // server-initiated (the round's alarm)
        return;
      }
      case 'error': {
        const err = new ApiError(409, msg.code, {
          error: msg.code,
          ...(msg.view ?? {}),
          ...(msg.retryAfterMs !== undefined ? { retryAfterMs: msg.retryAfterMs } : {}),
        });
        if (msg.rid && this.requests.has(msg.rid)) {
          const req = this.requests.get(msg.rid)!;
          this.requests.delete(msg.rid);
          return req.reject(err);
        }
        if (msg.rid && this.guessRids.has(msg.rid)) {
          const key = this.guessRids.get(msg.rid)!;
          this.guessRids.delete(msg.rid);
          return this.onGuessError(key, err);
        }
        return;
      }
      case 'achievements':
        return this.emit({ type: 'achievements', ids: msg.ids });
      case 'idle':
        return;
    }
  }

  /** A view the server sent on its own: the round's deadline passed (or a resync snapshot). */
  private onPush(view: GameView) {
    if (this.snapshot.view && view.sessionId && view.sessionId !== this.snapshot.view.sessionId) return;
    this.applyResult(view);
  }

  /**
   * Reconnected: the snapshot is the truth. Requests whose effect it already shows are answered from
   * it; everything else (and every unanswered guess) is sent again. Guesses are idempotent on the
   * server: a key that already counted comes back as a free `repeat`.
   */
  private onResync(hello: ServerMessage) {
    this.set({ reconnecting: false });
    this.armIdle();
    const snapshot = hello.t === 'view' ? hello.view : null;

    for (const [rid, req] of [...this.requests]) {
      if (snapshot && requestDone(req, snapshot)) {
        this.requests.delete(rid);
        req.resolve(snapshot);
      } else {
        this.channel?.send(req.msg);
      }
    }

    const roundRequestPending = this.requests.size > 0;
    if (snapshot && !roundRequestPending) {
      const sameRun = !this.snapshot.view || snapshot.sessionId === this.snapshot.view.sessionId;
      if (sameRun) {
        this.applyResult(snapshot);
        if (isActive(snapshot)) this.set({ deadline: this.now() + snapshot.timeLeft * 1000 });
      }
    }

    const unanswered = new Set(this.guessRids.values());
    this.guessRids.clear();
    for (const key of unanswered) {
      if (!isActive(this.snapshot.view)) {
        this.setPending(key, false);
      } else if (snapshot?.guessedKeys.includes(key)) {
        // It counted before the drop: report it from the snapshot.
        this.setPending(key, false);
        this.emit({ type: 'feedback', feedback: { kind: snapshot.wrongKeys.includes(key) ? 'wrong' : 'correct', key } });
      } else {
        this.wsGuess(key);
      }
    }
  }

  private onChannelEnded(reason: ChannelEnd) {
    this.clearIdleTimer();
    this.idle = false;
    if (reason === 'failed') this.wsRetryAt = this.now() + WS_RETRY_AFTER_MS;
    if (reason === 'unsupported') this.wsRetryAt = Infinity; // this server won't change mid-visit
    this.channel = null;
    this.set({ reconnecting: false, transport: 'http' });
    const requests = [...this.requests.values()];
    const keys = [...this.guessRids.values()];
    this.requests.clear();
    this.guessRids.clear();

    if (reason === 'replaced' || reason === 'deleted') {
      for (const req of requests) req.reject(new ChannelEndedError(reason));
      this.set({ busy: false, deadline: null, pendingKeys: EMPTY_KEYS });
      this.emit({ type: 'abort', reason: reason === 'replaced' ? 'session-replaced' : 'error' });
      return;
    }
    // Couldn't keep the socket: finish the run over HTTP (same server state, same session id).
    for (const req of requests) req.fallback().then(req.resolve, req.reject);
    const generation = this.generation;
    for (const key of keys) this.guessQueue = this.guessQueue.then(() => this.sendGuess(key, generation));
  }

  // ---- shared -----------------------------------------------------------------------
  /** Applies a guess/timeout/push result and reports achievements and the end of the round (once). */
  private applyResult(view: GameView, feedback?: () => void) {
    const wasActive = isActive(this.snapshot.view);
    this.apply(view);
    this.announceAchievements(view);
    feedback?.();
    if (wasActive) this.checkRoundOver(view);
  }

  private apply(view: GameView) {
    const previous = this.snapshot.view;
    // Points belong to the transition active → won. A repeated view of the same finished round (a
    // late reply to a pipelined guess) must not reset them; a new round clears them.
    let points = this.snapshot.roundPoints;
    if (view.status === 'active') points = 0;
    else if (view.status === 'round_won' && (!previous || isActive(previous))) {
      points = roundPoints(previous?.score ?? 0, view);
    }
    this.ref = nextRunRef(this.ref, view);
    this.set({ view, roundPoints: points, isGuestRun: this.ref.sessionId === undefined });
  }

  private announceAchievements(view: GameView) {
    if (view.newAchievements?.length) this.emit({ type: 'achievements', ids: view.newAchievements });
  }

  private checkRoundOver(view: GameView) {
    if (view.status === 'round_won' || view.status === 'lost') {
      this.set({ deadline: null });
      this.emit({ type: 'round-over', won: view.status === 'round_won' });
    }
  }

  private fail(err: unknown) {
    if (err instanceof ChannelEndedError) return; // onChannelEnded already reported it
    this.set({ busy: false, deadline: null, pendingKeys: EMPTY_KEYS });
    const code = err instanceof ApiError ? err.code : undefined;
    this.emit({
      type: 'abort',
      reason: code === 'SESSION_MISMATCH' || code === 'NO_SESSION' ? 'session-replaced' : 'error',
    });
  }

  private setPending(key: string, pending: boolean) {
    if (this.snapshot.pendingKeys.has(key) === pending) return;
    const next = new Set(this.snapshot.pendingKeys);
    if (pending) next.add(key);
    else next.delete(key);
    this.set({ pendingKeys: next });
  }

  private set(patch: Partial<GameSnapshot>) {
    if (this.disposed) return;
    this.snapshot = { ...this.snapshot, ...patch };
    this.stateListeners.forEach((l) => l());
  }

  private emit(event: GameEvent) {
    if (!this.disposed) this.eventListeners.forEach((l) => l(event));
  }
}

/** Does a post-reconnect snapshot already show the effect of this request? */
function requestDone(req: PendingRequest, snapshot: GameView): boolean {
  const before = req.before;
  switch (req.kind) {
    case 'start':
      return !before || snapshot.sessionId !== before.sessionId;
    case 'next':
      return !!before && snapshot.sessionId === before.sessionId && snapshot.round > before.round;
    case 'timeout':
      return snapshot.status !== 'active';
  }
}

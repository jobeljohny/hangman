import {
  DUEL_PROTOCOL_VERSION,
  type DuelBoard,
  type DuelClientMessage,
  type DuelPhase,
  type DuelPlayer,
  type DuelPlayerStatus,
  type DuelRoom,
  type DuelRounds,
  type DuelServerMessage,
} from '../api/duel';
import type { ApiErrorCode } from '../api/errors';
import type { GameTicket } from '../api/realtime';
import type { GuessFeedback } from './events';
import {
  RealtimeChannel,
  duelChannelProtocol,
  type ChannelEnd,
  type ChannelTimers,
  type WebSocketLike,
} from './realtime-channel';
import { GUESSABLE_KEY } from './rules';

/**
 * Client for one duel room (docs/duel/PLAN.md), shared by the web app (Angular adapter) and the
 * mobile app (React hook). The server runs the duel: this only sends commands, keeps the latest room
 * snapshot and the player's own board, and reports what happened as `DuelEvent`s.
 *
 * Time: the session doesn't tick. `deadline` is the local epoch ms at which the current phase ends,
 * already corrected for the difference between the server's clock and this device's.
 */

export interface DuelSessionDeps {
  /** The signed-in player's uid, to find "me" in the room. */
  uid: string;
  getTicket: () => Promise<GameTicket>;
  /** Absolute socket URL of this room for a ticket (`duelSocketUrl(base, code, ticket)`). */
  url: (ticket: string) => string;
  createSocket: (url: string) => WebSocketLike;
  /** Defaults to `Date.now`. */
  now?: () => number;
  /** Timers for the channel (tests). */
  timers?: ChannelTimers;
}

export type DuelConnection = 'idle' | 'connecting' | 'open' | 'reconnecting' | 'ended';

/** Why the session is over. `error` is the server's reason when joining was refused. */
export interface DuelEnd {
  reason: ChannelEnd;
  error?: ApiErrorCode;
}

export interface DuelSnapshot {
  readonly connection: DuelConnection;
  /** Latest room snapshot (with peers and my board patched in). Null until joined. */
  readonly room: DuelRoom | null;
  /** My board this round (null outside `playing` / `reveal`). */
  readonly board: DuelBoard | null;
  /** Keys sent but not answered yet (greyed out; never sent twice). */
  readonly pendingKeys: ReadonlySet<string>;
  /** Local epoch ms at which the current phase ends; null in the lobby and final. */
  readonly deadline: number | null;
  readonly me: DuelPlayer | null;
  readonly isHost: boolean;
  /** Set once the session ended for good. */
  readonly end: DuelEnd | null;
}

export type DuelEvent =
  /** Result of my latest guess. */
  | { type: 'feedback'; feedback: GuessFeedback }
  /** The room moved to a new phase (or round). */
  | { type: 'phase'; phase: DuelPhase; round: number }
  /** An opponent finished, left, or (dis)connected. */
  | { type: 'peer'; uid: string; status: DuelPlayerStatus; connected: boolean }
  /** A command was refused (e.g. `NOT_ENOUGH_PLAYERS`). */
  | { type: 'error'; code: ApiErrorCode }
  | { type: 'ended'; end: DuelEnd };

/** Errors from guesses racing the end of a round: harmless, not worth showing. */
const QUIET_ERRORS: readonly ApiErrorCode[] = ['ROUND_NOT_ACTIVE', 'INVALID_KEY'];

const EMPTY_KEYS: ReadonlySet<string> = /* @__PURE__ */ new Set();

/** Whole seconds left until `deadline` (0 when past or none), for countdowns. */
export function secondsLeft(deadline: number | null, now: number): number {
  return deadline === null ? 0 : Math.max(0, Math.ceil((deadline - now) / 1000));
}

export class DuelSession {
  private readonly now: () => number;
  private channel: RealtimeChannel<DuelServerMessage, DuelClientMessage> | null = null;
  private snapshot: DuelSnapshot = {
    connection: 'idle',
    room: null,
    board: null,
    pendingKeys: EMPTY_KEYS,
    deadline: null,
    me: null,
    isHost: false,
    end: null,
  };
  /** The server's reason for refusing the join, kept until the socket closes. */
  private joinError: ApiErrorCode | undefined;
  private disposed = false;
  private readonly stateListeners = new Set<() => void>();
  private readonly eventListeners = new Set<(event: DuelEvent) => void>();

  constructor(private readonly deps: DuelSessionDeps) {
    this.now = deps.now ?? Date.now;
  }

  // ---- observation (shaped for React's useSyncExternalStore) -------------------------
  readonly getSnapshot = (): DuelSnapshot => this.snapshot;

  readonly subscribe = (listener: () => void): (() => void) => {
    this.stateListeners.add(listener);
    return () => this.stateListeners.delete(listener);
  };

  onEvent(listener: (event: DuelEvent) => void): () => void {
    this.eventListeners.add(listener);
    return () => this.eventListeners.delete(listener);
  }

  // ---- lifecycle --------------------------------------------------------------------
  /** Opens the socket and joins the room. Resolves once joined, or once the join was refused / failed. */
  async connect(): Promise<void> {
    if (this.channel || this.disposed) return;
    const channel: RealtimeChannel<DuelServerMessage, DuelClientMessage> = new RealtimeChannel(
      this.deps,
      {
        message: (msg) => this.channel === channel && this.onFrame(msg),
        reconnecting: () => this.channel === channel && this.set({ connection: 'reconnecting', pendingKeys: EMPTY_KEYS }),
        resync: (hello) => {
          if (this.channel !== channel) return;
          this.set({ connection: 'open', pendingKeys: EMPTY_KEYS });
          this.onFrame(hello, true);
        },
        ended: (reason) => this.channel === channel && this.finish({ reason }),
      },
      this.deps.timers,
      duelChannelProtocol<DuelClientMessage>({ t: 'hello', v: DUEL_PROTOCOL_VERSION }),
    );
    this.channel = channel;
    this.set({ connection: 'connecting' });
    try {
      const hello = await channel.open();
      if (this.channel !== channel) return;
      this.set({ connection: 'open' });
      this.onFrame(hello, true);
    } catch {
      if (this.channel === channel) this.finish({ reason: 'failed' });
    }
  }

  /**
   * App lifecycle (mobile `AppState`, web `visibilitychange`): disconnect quietly in the background and
   * reconnect with a fresh snapshot when back. The duel keeps running on the server meanwhile.
   */
  setForeground(active: boolean) {
    if (!this.channel) return;
    if (active) this.channel.resume();
    else this.channel.suspend();
  }

  /** Stops emitting and closes the socket (without leaving: the player can come back). */
  dispose() {
    this.disposed = true;
    this.channel?.close();
    this.channel = null;
    this.stateListeners.clear();
    this.eventListeners.clear();
  }

  // ---- commands ---------------------------------------------------------------------
  /** Host, lobby: number of rounds. */
  configure(rounds: DuelRounds) {
    this.send({ t: 'config', rounds });
  }

  /** Host, lobby: start the duel (needs 2 connected players). */
  start() {
    this.send({ t: 'start' });
  }

  /** Host, final: back to the lobby with the same players. */
  rematch() {
    this.send({ t: 'rematch' });
  }

  /** Leaves the room for good (counts as played, not won, once the duel started). */
  leave() {
    if (!this.send({ t: 'leave' })) this.finish({ reason: 'left' });
  }

  /** Guesses a key (case-insensitive). Ignored outside my active board, and while the key is in flight. */
  guess(rawKey: string) {
    const key = rawKey.toLowerCase();
    const { room, board, pendingKeys } = this.snapshot;
    if (!GUESSABLE_KEY.test(key) || room?.phase !== 'playing' || board?.status !== 'playing') return;
    if (pendingKeys.has(key)) return;
    if (board.guessedKeys.includes(key)) {
      // Repeats never cost a life: answer locally without a round-trip.
      const kind = board.wrongKeys.includes(key) ? 'repeat-wrong' : 'repeat-correct';
      this.emit({ type: 'feedback', feedback: { kind, key } });
      return;
    }
    if (!this.send({ t: 'guess', key })) return;
    this.set({ pendingKeys: new Set([...pendingKeys, key]) });
  }

  // ---- frames -----------------------------------------------------------------------
  /** `hello`: the reply to the handshake (a snapshot, or the reason the join was refused). */
  private onFrame(msg: DuelServerMessage, hello = false) {
    switch (msg.t) {
      case 'room':
        return this.onRoom(msg.room);
      case 'board':
        return this.onBoard(msg.board);
      case 'peer':
        return this.onPeer(msg.uid, msg.status, msg.connected);
      case 'error':
        if (hello) {
          this.joinError = msg.code; // a refused join: the socket closes next
          return;
        }
        if (QUIET_ERRORS.includes(msg.code)) {
          this.set({ pendingKeys: EMPTY_KEYS });
          return;
        }
        return this.emit({ type: 'error', code: msg.code });
    }
  }

  private onRoom(room: DuelRoom) {
    const prev = this.snapshot.room;
    const offset = room.serverNow - this.now();
    const board = room.board;
    // Keys already answered by this snapshot are no longer pending; outside a round nothing is.
    const pending =
      room.phase === 'playing' && board
        ? new Set([...this.snapshot.pendingKeys].filter((k) => !board.guessedKeys.includes(k)))
        : EMPTY_KEYS;
    this.set({
      room,
      board,
      pendingKeys: pending.size ? pending : EMPTY_KEYS,
      deadline: room.phaseEndsAt === null ? null : room.phaseEndsAt - offset,
    });
    if (!prev || prev.phase !== room.phase || prev.round !== room.round) {
      this.emit({ type: 'phase', phase: room.phase, round: room.round });
    }
  }

  private onBoard(board: DuelBoard) {
    const { room, pendingKeys } = this.snapshot;
    if (!room || board.round !== room.round) return;
    const pending = new Set(pendingKeys);
    if (board.key) pending.delete(board.key);
    this.set({ board, pendingKeys: pending.size ? pending : EMPTY_KEYS });
    if (board.key && board.outcome === 'correct') this.emit({ type: 'feedback', feedback: { kind: 'correct', key: board.key } });
    if (board.key && board.outcome === 'wrong') this.emit({ type: 'feedback', feedback: { kind: 'wrong', key: board.key } });
  }

  private onPeer(uid: string, status: DuelPlayerStatus, connected: boolean) {
    const room = this.snapshot.room;
    if (!room) return;
    const players = room.players.map((p) => (p.uid === uid ? { ...p, status, connected } : p));
    this.set({ room: { ...room, players } });
    if (uid !== this.deps.uid) this.emit({ type: 'peer', uid, status, connected });
  }

  // ---- internals --------------------------------------------------------------------
  private send(msg: DuelClientMessage): boolean {
    return this.channel?.send(msg) ?? false;
  }

  private finish(end: DuelEnd) {
    if (this.snapshot.end) return;
    const full: DuelEnd = this.joinError ? { ...end, error: this.joinError } : end;
    this.channel?.close();
    this.channel = null;
    this.set({ connection: 'ended', end: full, pendingKeys: EMPTY_KEYS, deadline: null });
    this.emit({ type: 'ended', end: full });
  }

  private set(patch: Partial<DuelSnapshot>) {
    if (this.disposed) return;
    const next = { ...this.snapshot, ...patch };
    const me = next.room?.players.find((p) => p.uid === this.deps.uid) ?? null;
    this.snapshot = { ...next, me, isHost: !!next.room && next.room.hostUid === this.deps.uid };
    for (const l of this.stateListeners) l();
  }

  private emit(event: DuelEvent) {
    if (this.disposed) return;
    for (const l of this.eventListeners) l(event);
  }
}

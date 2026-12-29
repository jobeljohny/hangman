import {
  DUEL_CLOSE,
  DUEL_IDLE_EXPIRY_MS,
  DUEL_PROTOCOL_VERSION,
  DUEL_REVEAL_MS,
  DUEL_SPLASH_MS,
  DUEL_STANDINGS_MS,
  MAX_DUEL_PLAYERS,
  MIN_DUEL_PLAYERS,
  WS_CLOSE,
  WS_PING,
  WS_PONG,
  duelResult,
  duelRoundScore,
  isDuelRounds,
  rankStandings,
  ranksOf,
  type ApiErrorCode,
  type DuelBoard,
  type DuelClientMessage,
  type DuelPhase,
  type DuelPlayer,
  type DuelPlayerStatus,
  type DuelResult,
  type DuelReveal,
  type DuelRoom as DuelRoomView,
  type DuelRounds,
  type DuelServerMessage,
  type DuelStanding,
  type GuessOutcome,
} from '@hangman/shared';
import { DurableObject } from 'cloudflare:workers';
import {
  KEY_REGEX,
  MAX_LIVES,
  ROUND_MS,
  applyGuess,
  buildTemplate,
  clueOf,
  hasDigit,
  duelPoolForRound,
  pickRandomMovie,
  pickRevealedKey,
  timeLeftSeconds,
  type Movie,
} from './game-logic';
import type { Env, GameState } from './types';

/**
 * One Durable Object per duel room (`DUEL.idFromName(code)`). See docs/duel/PLAN.md.
 *
 * Lobby
 *  - Created by `POST /api/duels` (RPC `create`), which makes the caller the host.
 *  - Players connect over a hibernatable WebSocket and **join on `hello`**. A browser cannot read the
 *    body of a failed upgrade, so join errors are an `error` frame followed by a close
 *    (`DUEL_CLOSE.ROOM_CLOSED`, which tells the client not to reconnect).
 *  - A player whose socket stays closed for `LOBBY_DISCONNECT_GRACE_MS` is dropped (by the alarm), and the
 *    host role passes to the next player in join order. An empty room deletes itself.
 *
 * Duel (the room is locked from `start` on)
 *  - `start` picks all the movies at once (the only D1 reads of a duel), then the alarm drives
 *    splash → [playing → reveal → standings] × rounds, with the last reveal going straight to final.
 *  - Everyone plays the same movie with the same free letter. A guess is in-memory work plus one storage
 *    write. A round ends when every player still in is done, or at the deadline (+ grace).
 *  - The title is only sent in `reveal`, after the round ended, never earlier, not even to a solver.
 *  - A player who leaves stays listed as `left` and can't win. If only one player remains after at least
 *    one round, they win by forfeit; before that, the room goes back to the lobby.
 *  - At the end, players still disconnected count as `left`. Duel stats go through an outbox in storage
 *    (one D1 batch, retried from the alarm).
 *
 * Any lobby or final room idle for `DUEL_IDLE_EXPIRY_MS` deletes itself.
 * All state is one small `room` object in storage, written after every change and before any D1 await.
 */

/** How long a player can be disconnected in the lobby before being dropped. */
export const LOBBY_DISCONNECT_GRACE_MS = 60_000;
/**
 * How long a round stays open after its 60 s, for guesses still in flight. Much shorter than the solo
 * game's grace: every player watches the clock sit at 0 until the round ends, so it must feel instant.
 */
export const DUEL_GRACE_MS = 600;
const MAX_FRAMES_PER_SECOND = 30;
const STATS_RETRY_MS = [5_000, 30_000, 300_000];

interface Member {
  uid: string;
  username: string;
  rank: number | null;
  roundsWon: number;
  status: DuelPlayerStatus;
  score: number;
  joinedAt: number;
  /** When the player's last socket closed, or null while connected. */
  disconnectedAt: number | null;
}

/** A player's board in the current round. */
interface Board {
  guessedKeys: string[];
  lives: number;
  status: 'playing' | 'solved' | 'failed';
  points: number;
  finishedAt: number | null;
}

/** One `duels` row (migration 0009). */
interface DuelLogRow {
  /** `endedAt * 1024 + 10 random bits`: time-ordered, unique, and the retry guard of the stats write. */
  id: number;
  endedAt: number;
  rounds: number;
  /** Final standings order. */
  players: { uid: string; score: number; rank: number; left: boolean }[];
  winner: string | null;
}

/** Duel stats waiting to be written to D1. */
interface StatsEntry {
  id: string;
  played: string[];
  winner: string | null;
  /** Absent on entries queued before the duel log existed: those are written without it. */
  log?: DuelLogRow;
}

/** Log id for a duel that ended at `endedAt`. Stays below 2^53 until the year 2248. */
export function duelLogId(endedAt: number): number {
  return endedAt * 1024 + Math.floor(Math.random() * 1024);
}

export interface RoomState {
  code: string;
  hostUid: string;
  rounds: DuelRounds;
  phase: DuelPhase;
  /** Display deadline of the phase (for `playing`: end of the 60 s, without the grace). */
  phaseEndsAt: number | null;
  /** Current round, 1-based (0 before the first one). */
  round: number;
  /** Join order. */
  players: Member[];
  lastActivity: number;
  /** One per round, picked at start. */
  movies: Movie[];
  roundStartedAt: number | null;
  revealedKey: string | null;
  boards: Record<string, Board>;
  /** Standings after the last finished round. */
  standings: DuelStanding[] | null;
  reveal: DuelReveal | null;
  result: DuelResult | null;
  outbox: StatsEntry[];
  retry: { attempts: number; at: number } | null;
}

interface SocketInfo {
  uid: string;
  /** Set once `hello` succeeded. Cleared before the server closes the socket, so it no longer counts. */
  joined: boolean;
  /**
   * The player's board mid-round when it isn't in storage yet. A guess that doesn't finish the board
   * is kept here (it survives hibernation) instead of rewriting the whole room: the free plan allows
   * 100k storage rows written per day. Folded back in after a wake and saved as the socket closes.
   */
  board?: { round: number; keys: string[]; lives: number };
}

export type CreateOutcome = 'created' | 'taken' | 'no-profile';

const IN_DUEL: readonly DuelPhase[] = ['splash', 'playing', 'reveal', 'standings'];

export class DuelRoom extends DurableObject<Env> {
  private room: RoomState | null = null;
  private readonly frames = new WeakMap<WebSocket, { second: number; count: number }>();
  /** Serialises outbox flushes. */
  private flushChain: Promise<void> = Promise.resolve();
  /** Some board's latest guesses are only in its socket's attachment. */
  private boardsDirty = false;
  /** The alarm time this instance last set (null: unknown, e.g. after a wake). */
  private alarmAt: number | null = null;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair(WS_PING, WS_PONG));
    void ctx.blockConcurrencyWhile(async () => {
      this.room = (await ctx.storage.get<RoomState>('room')) ?? null;
      for (const ws of ctx.getWebSockets()) this.recoverBoard(ws);
    });
  }

  // =====================================================================================
  // RPC
  // =====================================================================================

  /** Sets up a new room with `uid` as host. `taken` when this code is already in use. */
  async create(code: string, uid: string, rounds: DuelRounds): Promise<CreateOutcome> {
    return this.ctx.blockConcurrencyWhile(async () => {
      if (this.room) return 'taken';
      const host = await this.loadMember(uid);
      if (!host) return 'no-profile';
      const now = Date.now();
      // The host counts as disconnected until their socket joins: if it never does, the room is dropped.
      host.disconnectedAt = now;
      this.room = {
        code,
        hostUid: uid,
        rounds,
        phase: 'lobby',
        phaseEndsAt: null,
        round: 0,
        players: [host],
        lastActivity: now,
        movies: [],
        roundStartedAt: null,
        revealedKey: null,
        boards: {},
        standings: null,
        reveal: null,
        result: null,
        outbox: [],
        retry: null,
      };
      await this.save();
      return 'created';
    });
  }

  // =====================================================================================
  // WebSocket (hibernatable)
  // =====================================================================================

  async fetch(request: Request): Promise<Response> {
    const uid = request.headers.get('x-hangman-uid');
    if (request.headers.get('Upgrade')?.toLowerCase() !== 'websocket' || !uid) {
      return new Response('Expected a WebSocket upgrade', { status: 426 });
    }
    const { 0: client, 1: server } = new WebSocketPair();
    this.ctx.acceptWebSocket(server);
    server.serializeAttachment({ uid, joined: false } satisfies SocketInfo);
    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(ws: WebSocket, message: string | ArrayBuffer): Promise<void> {
    if (this.rateLimited(ws)) {
      this.closeSocket(ws, WS_CLOSE.RATE_LIMITED, 'rate limited');
      return;
    }
    const info = ws.deserializeAttachment() as SocketInfo | null;
    const msg = parseDuelMessage(message);
    if (!info?.uid || !msg) return send(ws, { t: 'error', code: 'INVALID_MESSAGE' });

    try {
      if (msg.t === 'hello') return await this.hello(ws, info.uid, msg.v);
      if (!info.joined || !this.room) return send(ws, { t: 'error', code: 'INVALID_STATE' });
      const error = await this.command(ws, info.uid, msg);
      if (error) send(ws, { t: 'error', code: error });
    } catch (err) {
      console.error('duel command', err);
      send(ws, { t: 'error', code: 'INTERNAL_ERROR' });
    }
  }

  async webSocketClose(ws: WebSocket, code: number): Promise<void> {
    const info = ws.deserializeAttachment() as SocketInfo | null;
    this.recoverBoard(ws);
    // Stop counting this socket (it can still be listed by getWebSockets() while closing).
    this.closeSocket(ws, code === 1005 || code === 1006 ? 1000 : code, 'closing');
    const room = this.room;
    const member = info?.joined ? room?.players.find((p) => p.uid === info.uid) : undefined;
    const gone = !!member && !this.socketsOf(member.uid).length;
    if (gone) member.disconnectedAt = Date.now();
    // One write for both: the disconnect, and the guesses only this socket's attachment held.
    if (gone || this.boardsDirty) await this.save();
    if (gone) this.broadcast({ t: 'peer', uid: member.uid, status: member.status, connected: false });
  }

  async webSocketError(ws: WebSocket): Promise<void> {
    await this.webSocketClose(ws, 1006);
  }

  // =====================================================================================
  // Alarm: phase timers, stats retry, lobby clean-up, idle expiry
  // =====================================================================================

  async alarm(): Promise<void> {
    this.alarmAt = null; // fired: nothing is scheduled now
    const room = this.room;
    if (!room) return;
    const now = Date.now();

    if (room.outbox.length && (!room.retry || now >= room.retry.at)) await this.flush();
    if (!this.room) return;

    if ((room.phase === 'lobby' || room.phase === 'final') && now >= room.lastActivity + DUEL_IDLE_EXPIRY_MS) {
      return this.destroy();
    }

    const deadline = this.phaseDeadline();
    if (deadline !== null && now >= deadline) {
      await this.advance(now);
      return;
    }

    if (room.phase === 'lobby') {
      const before = room.players.length;
      room.players = room.players.filter(
        (p) => p.disconnectedAt === null || now - p.disconnectedAt < LOBBY_DISCONNECT_GRACE_MS,
      );
      if (!room.players.length) return this.destroy();
      if (room.players.length !== before) {
        this.passHost();
        await this.save();
        this.broadcastRoom();
        return;
      }
    }
    await this.scheduleAlarm();
  }

  /** Moves past a timed phase whose deadline has passed. */
  private async advance(now: number) {
    const room = this.room!;
    switch (room.phase) {
      case 'splash':
        return this.startRound(1, now);
      case 'playing':
        return this.endRound(now);
      case 'reveal':
        if (room.round >= room.rounds) return this.finish(now);
        room.phase = 'standings';
        room.phaseEndsAt = now + DUEL_STANDINGS_MS;
        room.lastActivity = now;
        await this.save();
        return this.broadcastRoom();
      case 'standings':
        return this.startRound(room.round + 1, now);
      default:
        return this.scheduleAlarm();
    }
  }

  // =====================================================================================
  // Commands
  // =====================================================================================

  private async hello(ws: WebSocket, uid: string, v: number): Promise<void> {
    if (v !== DUEL_PROTOCOL_VERSION) {
      this.closeSocket(ws, WS_CLOSE.UNSUPPORTED, 'unsupported protocol version');
      return;
    }
    // Loading a new member's profile awaits D1: block other events so two joins can't both pass the
    // capacity check.
    const error = await this.ctx.blockConcurrencyWhile(async (): Promise<ApiErrorCode | null> => {
      const room = this.room;
      if (!room) return 'ROOM_NOT_FOUND';
      let member = room.players.find((p) => p.uid === uid);
      if (member?.status === 'left') return 'ROOM_LOCKED';
      if (!member) {
        if (room.phase !== 'lobby') return 'ROOM_LOCKED';
        if (room.players.length >= MAX_DUEL_PLAYERS) return 'ROOM_FULL';
        member = (await this.loadMember(uid)) ?? undefined;
        if (!member) return 'PROFILE_REQUIRED';
        room.players.push(member);
      }
      member.disconnectedAt = null;
      room.lastActivity = Date.now();
      await this.save();
      return null;
    });

    if (error) {
      send(ws, { t: 'error', code: error });
      this.closeSocket(ws, DUEL_CLOSE.ROOM_CLOSED, 'cannot join');
      return;
    }
    // One live socket per player: a newer connection replaces any older one (another tab or device).
    for (const old of this.socketsOf(uid)) this.closeSocket(old, WS_CLOSE.REPLACED, 'replaced');
    ws.serializeAttachment({ uid, joined: true } satisfies SocketInfo);
    this.broadcastRoom();
  }

  /** Runs a command from a joined player. Returns an error code to send back, or null. */
  private async command(ws: WebSocket, uid: string, msg: DuelClientMessage): Promise<ApiErrorCode | null> {
    const room = this.room!;
    const isHost = room.hostUid === uid;
    switch (msg.t) {
      case 'config': {
        if (!isHost) return 'NOT_HOST';
        if (room.phase !== 'lobby') return 'INVALID_STATE';
        if (!isDuelRounds(msg.rounds)) return 'INVALID_ROUNDS';
        room.rounds = msg.rounds;
        break;
      }
      case 'start': {
        if (!isHost) return 'NOT_HOST';
        return this.start();
      }
      case 'guess':
        return this.guess(ws, uid, msg.key);
      case 'leave':
        return this.leave(uid);
      case 'rematch': {
        if (!isHost) return 'NOT_HOST';
        if (room.phase !== 'final') return 'INVALID_STATE';
        room.players = room.players
          .filter((p) => p.status !== 'left')
          .map((p) => ({ ...p, status: 'waiting', score: 0 }));
        this.resetDuel();
        break;
      }
      case 'hello':
        return null; // handled before
    }
    room.lastActivity = Date.now();
    await this.save();
    this.broadcastRoom();
    return null;
  }

  /** Host only. Locks the room, picks the movies and shows the splash. */
  private async start(): Promise<ApiErrorCode | null> {
    // Picking movies awaits D1: nothing else may run meanwhile (a join, a second start, a leave).
    const error = await this.ctx.blockConcurrencyWhile(async (): Promise<ApiErrorCode | null> => {
      const room = this.room;
      if (!room || room.phase !== 'lobby') return 'INVALID_STATE';
      const connected = room.players.filter((p) => p.disconnectedAt === null);
      if (connected.length < MIN_DUEL_PLAYERS) return 'NOT_ENOUGH_PLAYERS';

      const movies: Movie[] = [];
      try {
        for (let i = 0; i < room.rounds; i++) {
          const pool = duelPoolForRound(i + 1, room.rounds);
          movies.push(await pickRandomMovie(this.env.DB, movies.map((m) => m.id), pool));
        }
      } catch (err) {
        if (err instanceof Error && err.message === 'NO_MOVIES') return 'NO_MOVIES';
        throw err;
      }

      const now = Date.now();
      // Players who are away when the duel starts are dropped: the room is locked from here on.
      room.players = connected.map((p) => ({ ...p, status: 'waiting', score: 0 }));
      this.resetDuel();
      room.movies = movies;
      room.phase = 'splash';
      room.phaseEndsAt = now + DUEL_SPLASH_MS;
      room.lastActivity = now;
      await this.save();
      return null;
    });
    if (!error) this.broadcastRoom();
    return error;
  }

  private async guess(ws: WebSocket, uid: string, rawKey: string): Promise<ApiErrorCode | null> {
    const room = this.room!;
    const key = rawKey.toLowerCase();
    if (!KEY_REGEX.test(key)) return 'INVALID_KEY';
    const member = room.players.find((p) => p.uid === uid);
    const board = room.boards[uid];
    if (room.phase !== 'playing' || !member || member.status !== 'playing' || !board || board.status !== 'playing') {
      return 'ROUND_NOT_ACTIVE';
    }

    const now = Date.now();
    const movie = this.movie();
    const before: GameState = {
      sessionId: room.code,
      movieId: movie.id,
      title: movie.title,
      round: 1,
      score: 0,
      lives: board.lives,
      revealedKey: room.revealedKey!,
      guessedKeys: board.guessedKeys,
      usedMovieIds: [],
      roundStartedAt: room.roundStartedAt!,
      status: 'active',
    };
    const { state: after, outcome } = applyGuess(before, key, now);
    board.guessedKeys = after.guessedKeys;
    board.lives = after.lives;
    if (after.status === 'round_won') {
      board.status = 'solved';
      board.points = duelRoundScore(after.lives, timeLeftSeconds(room.roundStartedAt!, now));
      board.finishedAt = now;
    } else if (after.status === 'lost') {
      board.status = 'failed';
      board.finishedAt = now;
    }
    member.status = board.status;
    room.lastActivity = now;

    const finished = board.status !== 'playing';
    const roundOver = finished && this.everyoneDone();
    if (roundOver) return this.endRound(now, { ws, uid, outcome, key }).then(() => null);

    if (finished || !this.keepBoard(ws, uid, board)) await this.save();
    send(ws, { t: 'board', board: this.boardView(uid, { outcome, key })! });
    if (finished) this.broadcast({ t: 'peer', uid, status: member.status, connected: true });
    return null;
  }

  /** In the lobby a player who leaves is removed. Once the duel started they stay listed as `left`. */
  private async leave(uid: string): Promise<null> {
    const room = this.room!;
    if (room.phase === 'lobby') {
      room.players = room.players.filter((p) => p.uid !== uid);
    } else {
      const member = room.players.find((p) => p.uid === uid);
      if (member) member.status = 'left';
    }
    for (const ws of this.socketsOf(uid)) this.closeSocket(ws, DUEL_CLOSE.LEFT, 'left');

    const remaining = room.players.filter((p) => p.status !== 'left');
    if (!remaining.length) {
      await this.destroy();
      return null;
    }
    this.passHost();
    const now = Date.now();
    room.lastActivity = now;

    if (IN_DUEL.includes(room.phase) && remaining.length === 1) {
      // Forfeit. Before any round finished it isn't a duel yet: back to the lobby instead.
      if (room.standings) return this.finish(now).then(() => null);
      room.players = remaining.map((p) => ({ ...p, status: 'waiting', score: 0 }));
      this.resetDuel();
    } else if (room.phase === 'playing' && this.everyoneDone()) {
      return this.endRound(now).then(() => null);
    }
    await this.save();
    this.broadcastRoom();
    return null;
  }

  // =====================================================================================
  // Rounds
  // =====================================================================================

  private async startRound(round: number, now: number) {
    const room = this.room!;
    const movie = room.movies[round - 1]!;
    const revealedKey = pickRevealedKey(movie.title);
    room.round = round;
    room.phase = 'playing';
    room.roundStartedAt = now;
    room.phaseEndsAt = now + ROUND_MS;
    room.revealedKey = revealedKey;
    room.reveal = null;
    room.boards = {};
    for (const p of room.players) {
      if (p.status === 'left') continue;
      p.status = 'playing';
      room.boards[p.uid] = { guessedKeys: [revealedKey], lives: MAX_LIVES, status: 'playing', points: 0, finishedAt: null };
    }
    room.lastActivity = now;
    await this.save();
    this.broadcastRoom();
  }

  /**
   * Ends the current round: whoever is still playing fails, points are added and the answer is revealed.
   * `last` is the guess that finished the round, answered with its outcome before the snapshot.
   */
  private async endRound(now: number, last?: { ws: WebSocket; uid: string; outcome: GuessOutcome; key: string }) {
    const room = this.room!;
    const movie = this.movie();
    const points: Record<string, number> = {};
    for (const p of room.players) {
      const board = room.boards[p.uid];
      if (board?.status === 'playing') {
        board.status = 'failed';
        board.finishedAt = now;
      }
      points[p.uid] = board?.points ?? 0;
      if (p.status !== 'left') {
        p.score += points[p.uid]!;
        p.status = board?.status ?? 'failed';
      }
    }
    const solvers = room.players
      .filter((p) => room.boards[p.uid]?.status === 'solved')
      .sort((a, b) => room.boards[a.uid]!.finishedAt! - room.boards[b.uid]!.finishedAt!)
      .map((p) => p.uid);

    const standings = this.rank();
    const { year } = clueOf(movie);
    room.standings = standings;
    room.reveal = {
      round: room.round,
      title: movie.title,
      ...(year !== undefined ? { year } : {}),
      solvers,
      points,
      standings,
    };
    room.phase = 'reveal';
    room.phaseEndsAt = now + DUEL_REVEAL_MS;
    room.lastActivity = now;
    await this.save();
    if (last) send(last.ws, { t: 'board', board: this.boardView(last.uid, { outcome: last.outcome, key: last.key })! });
    this.broadcastRoom();
  }

  /** Final standings, result and stats. Players still disconnected count as left. */
  private async finish(now: number) {
    const room = this.room!;
    for (const p of room.players) {
      if (p.status !== 'left' && p.disconnectedAt !== null) p.status = 'left';
    }
    // After the last reveal, rank changes are relative to before that round (as the reveal showed them).
    // On a forfeit, relative to the last standings.
    let prevRanks: Map<string, number> | undefined;
    if (room.phase === 'reveal' && room.reveal) {
      prevRanks = new Map();
      for (const s of room.reveal.standings) if (s.prevRank !== null) prevRanks.set(s.uid, s.prevRank);
    }
    const result = duelResult(this.rank(prevRanks));
    for (const p of room.players) if (p.status !== 'left') p.status = 'waiting';

    room.result = result;
    room.standings = result.standings;
    room.phase = 'final';
    room.phaseEndsAt = null;
    room.boards = {};
    room.lastActivity = now;
    room.outbox.push({
      id: crypto.randomUUID(),
      played: room.players.map((p) => p.uid),
      winner: result.winnerUid,
      log: {
        id: duelLogId(now),
        endedAt: now,
        rounds: room.rounds,
        players: result.standings.map((s) => ({ uid: s.uid, score: s.score, rank: s.rank, left: s.left })),
        winner: result.winnerUid,
      },
    });
    await this.save();
    this.broadcastRoom();
    await this.flush();
  }

  /** Standings from the current scores. Ranks before this round come from the last standings. */
  private rank(prevRanks?: ReadonlyMap<string, number>): DuelStanding[] {
    const room = this.room!;
    return rankStandings(
      room.players.map((p) => ({ uid: p.uid, score: p.score, left: p.status === 'left' })),
      prevRanks ?? (room.standings ? ranksOf(room.standings) : undefined),
    );
  }

  /** Every player still in the duel has finished this round. */
  private everyoneDone(): boolean {
    const room = this.room!;
    return room.players.every((p) => p.status === 'left' || room.boards[p.uid]?.status !== 'playing');
  }

  private resetDuel() {
    const room = this.room!;
    room.phase = 'lobby';
    room.phaseEndsAt = null;
    room.round = 0;
    room.movies = [];
    room.roundStartedAt = null;
    room.revealedKey = null;
    room.boards = {};
    room.standings = null;
    room.reveal = null;
    room.result = null;
  }

  private movie(): Movie {
    const room = this.room!;
    return room.movies[room.round - 1]!;
  }

  /** When the current phase must advance (the server deadline: with grace while playing). */
  private phaseDeadline(): number | null {
    const room = this.room!;
    if (room.phase === 'playing') return room.roundStartedAt! + ROUND_MS + DUEL_GRACE_MS;
    if (room.phase === 'splash' || room.phase === 'reveal' || room.phase === 'standings') return room.phaseEndsAt;
    return null;
  }

  // =====================================================================================
  // Stats outbox
  // =====================================================================================

  /** Writes pending duel stats to D1. On failure they stay in the outbox and the alarm retries. */
  private flush(): Promise<void> {
    this.flushChain = this.flushChain.then(() => this.flushOnce()).catch((err) => console.error('duel flush', err));
    return this.flushChain;
  }

  private async flushOnce() {
    const room = this.room;
    if (!room?.outbox.length) return;
    const entries = [...room.outbox];
    const db = this.env.DB;
    const stmts: D1PreparedStatement[] = [];
    for (const e of entries) {
      // The log row goes in last. A batch retried after it already landed (e.g. the outbox save
      // failed afterwards) finds the row, so the counters don't count the duel twice.
      const log = e.log;
      const guard = log ? ' AND NOT EXISTS (SELECT 1 FROM duels WHERE id = ?)' : '';
      const guardArgs = log ? [log.id] : [];
      if (e.played.length) {
        stmts.push(
          db
            .prepare(
              `UPDATE statistics SET duels_played = duels_played + 1 WHERE uid IN (${e.played.map(() => '?').join(', ')})${guard}`,
            )
            .bind(...e.played, ...guardArgs),
        );
      }
      if (e.winner) {
        stmts.push(db.prepare(`UPDATE statistics SET duels_won = duels_won + 1 WHERE uid = ?${guard}`).bind(e.winner, ...guardArgs));
      }
      if (log) {
        stmts.push(
          db
            .prepare('INSERT OR IGNORE INTO duels (id, ended_at, rounds, players, winner) VALUES (?, ?, ?, ?, ?)')
            .bind(log.id, log.endedAt, log.rounds, JSON.stringify(log.players), log.winner),
        );
      }
    }
    try {
      if (stmts.length) await db.batch(stmts);
      const done = new Set(entries.map((e) => e.id));
      if (this.room) {
        this.room.outbox = this.room.outbox.filter((e) => !done.has(e.id));
        this.room.retry = null;
        await this.save();
      }
    } catch (err) {
      console.error('duel stats', err);
      if (this.room) {
        const attempts = (this.room.retry?.attempts ?? 0) + 1;
        const delay = STATS_RETRY_MS[Math.min(attempts - 1, STATS_RETRY_MS.length - 1)]!;
        this.room.retry = { attempts, at: Date.now() + delay };
        await this.save();
      }
    }
  }

  // =====================================================================================
  // Helpers
  // =====================================================================================

  /** Gives the host role to the first remaining player in join order, if the host is gone. */
  private passHost() {
    const room = this.room!;
    const active = room.players.filter((p) => p.status !== 'left');
    if (!active.some((p) => p.uid === room.hostUid) && active[0]) room.hostUid = active[0].uid;
  }

  /** Profile, title progress and global rank (null when unranked). One D1 read. */
  private async loadMember(uid: string): Promise<Member | null> {
    const row = await this.env.DB.prepare(
      `SELECT u.username, s.rounds_won AS roundsWon,
              CASE WHEN s.highscore > 0
                   THEN (SELECT COUNT(*) FROM statistics o WHERE o.highscore > s.highscore) + 1 END AS rank
         FROM users u JOIN statistics s ON s.uid = u.uid
        WHERE u.uid = ?`,
    )
      .bind(uid)
      .first<{ username: string; roundsWon: number; rank: number | null }>();
    if (!row) return null;
    return {
      uid,
      username: row.username,
      rank: row.rank ?? null,
      roundsWon: row.roundsWon,
      status: 'waiting',
      score: 0,
      joinedAt: Date.now(),
      disconnectedAt: null,
    };
  }

  /** The player's own board (during `playing` and `reveal`), never containing the unrevealed title. */
  private boardView(uid: string, extra: { outcome?: GuessOutcome; key?: string } = {}): DuelBoard | null {
    const room = this.room!;
    const board = room.boards[uid];
    if (!board || (room.phase !== 'playing' && room.phase !== 'reveal')) return null;
    const movie = this.movie();
    return {
      round: room.round,
      template: buildTemplate(movie.title, board.guessedKeys),
      revealedKey: room.revealedKey!,
      guessedKeys: board.guessedKeys,
      wrongKeys: board.guessedKeys.filter((k) => !movie.title.includes(k)),
      hasDigit: hasDigit(movie.title),
      lives: board.lives,
      maxLives: MAX_LIVES,
      status: board.status,
      points: board.points,
      ...clueOf(movie),
      ...extra,
    };
  }

  private snapshot(forUid: string): DuelRoomView {
    const room = this.room!;
    return {
      code: room.code,
      phase: room.phase,
      phaseEndsAt: room.phaseEndsAt,
      serverNow: Date.now(),
      hostUid: room.hostUid,
      rounds: room.rounds,
      round: room.round,
      players: room.players.map(
        (p): DuelPlayer => ({
          uid: p.uid,
          username: p.username,
          rank: p.rank,
          roundsWon: p.roundsWon,
          status: p.status,
          connected: p.disconnectedAt === null,
          score: p.score,
        }),
      ),
      board: this.boardView(forUid),
      reveal: room.phase === 'reveal' || room.phase === 'standings' ? room.reveal : null,
      result: room.phase === 'final' ? room.result : null,
    };
  }

  private async save() {
    await this.ctx.storage.put('room', this.room);
    this.boardsDirty = false;
    await this.scheduleAlarm();
  }

  /** Keeps a mid-round board in the player's socket attachment. False if it can't (save instead). */
  private keepBoard(ws: WebSocket, uid: string, board: Board): boolean {
    try {
      ws.serializeAttachment({
        uid,
        joined: true,
        board: { round: this.room!.round, keys: board.guessedKeys, lives: board.lives },
      } satisfies SocketInfo);
      this.boardsDirty = true;
      return true;
    } catch (err) {
      console.error('attachment', err);
      return false;
    }
  }

  /** Folds a socket's unsaved board back into the room (after a wake, or as the socket closes). */
  private recoverBoard(ws: WebSocket) {
    const info = ws.deserializeAttachment() as SocketInfo | null;
    const room = this.room;
    const saved = info?.board;
    if (!saved || !room || room.phase !== 'playing' || room.round !== saved.round) return;
    const board = room.boards[info.uid];
    if (!board || board.status !== 'playing' || saved.keys.length <= board.guessedKeys.length) return;
    board.guessedKeys = saved.keys;
    board.lives = saved.lives;
    this.boardsDirty = true;
  }

  private async scheduleAlarm() {
    const room = this.room;
    if (!room) return;
    const times: number[] = [];
    if (room.phase === 'lobby' || room.phase === 'final') times.push(room.lastActivity + DUEL_IDLE_EXPIRY_MS);
    const deadline = this.phaseDeadline();
    if (deadline !== null) times.push(deadline);
    if (room.outbox.length) times.push(room.retry?.at ?? Date.now());
    if (room.phase === 'lobby') {
      for (const p of room.players) {
        if (p.disconnectedAt !== null) times.push(p.disconnectedAt + LOBBY_DISCONNECT_GRACE_MS);
      }
    }
    if (!times.length) return;
    // Each set is a storage write: only set a new time.
    const at = Math.min(...times);
    if (at === this.alarmAt) return;
    await this.ctx.storage.setAlarm(at);
    this.alarmAt = at;
  }

  /** Writes any pending stats, closes every socket and deletes the room. */
  private async destroy() {
    if (this.room?.outbox.length) await this.flush();
    for (const ws of this.ctx.getWebSockets()) this.closeSocket(ws, DUEL_CLOSE.ROOM_CLOSED, 'room closed');
    this.room = null;
    this.boardsDirty = false;
    this.alarmAt = null;
    await this.ctx.storage.deleteAlarm();
    await this.ctx.storage.deleteAll();
  }

  /** Joined, open sockets of a player. */
  private socketsOf(uid: string): WebSocket[] {
    return this.ctx.getWebSockets().filter((ws) => {
      const info = ws.deserializeAttachment() as SocketInfo | null;
      return info?.joined && info.uid === uid;
    });
  }

  private joinedSockets(): { ws: WebSocket; uid: string }[] {
    const out: { ws: WebSocket; uid: string }[] = [];
    for (const ws of this.ctx.getWebSockets()) {
      const info = ws.deserializeAttachment() as SocketInfo | null;
      if (info?.joined) out.push({ ws, uid: info.uid });
    }
    return out;
  }

  private broadcastRoom() {
    if (!this.room) return;
    for (const { ws, uid } of this.joinedSockets()) send(ws, { t: 'room', room: this.snapshot(uid) });
  }

  private broadcast(msg: DuelServerMessage) {
    for (const { ws } of this.joinedSockets()) send(ws, msg);
  }

  /** Marks the socket as no longer joined (so it stops counting), then closes it. */
  private closeSocket(ws: WebSocket, code: number, reason: string) {
    try {
      const info = ws.deserializeAttachment() as SocketInfo | null;
      if (info?.joined) ws.serializeAttachment({ ...info, joined: false } satisfies SocketInfo);
    } catch {
      /* already closed */
    }
    try {
      ws.close(code, reason);
    } catch {
      /* already closing */
    }
  }

  private rateLimited(ws: WebSocket): boolean {
    const second = Math.floor(Date.now() / 1000);
    const f = this.frames.get(ws);
    if (!f || f.second !== second) {
      this.frames.set(ws, { second, count: 1 });
      return false;
    }
    return ++f.count > MAX_FRAMES_PER_SECOND;
  }
}

function send(ws: WebSocket, msg: DuelServerMessage) {
  try {
    ws.send(JSON.stringify(msg));
  } catch {
    /* socket closed meanwhile: the client resyncs with `hello` */
  }
}

export function parseDuelMessage(raw: string | ArrayBuffer): DuelClientMessage | null {
  if (typeof raw !== 'string' || raw.length > 256) return null;
  let msg: unknown;
  try {
    msg = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!msg || typeof msg !== 'object') return null;
  const m = msg as Record<string, unknown>;
  switch (m.t) {
    case 'hello':
      return typeof m.v === 'number' ? { t: 'hello', v: m.v } : null;
    case 'config':
      // Validated by the command (INVALID_ROUNDS), so a bad value gets a precise error.
      return typeof m.rounds === 'number' ? { t: 'config', rounds: m.rounds as DuelRounds } : null;
    case 'guess':
      return typeof m.key === 'string' && m.key.length <= 4 ? { t: 'guess', key: m.key } : null;
    case 'start':
    case 'leave':
    case 'rematch':
      return { t: m.t };
    default:
      return null;
  }
}

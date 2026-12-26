import {
  REALTIME_PROTOCOL_VERSION,
  WS_CLOSE,
  WS_PING,
  WS_PONG,
  type ApiErrorCode,
  type ClientMessage,
  type GameView,
  type ServerMessage,
} from '@hangman/shared';
import { DurableObject } from 'cloudflare:workers';
import { evaluateAchievements, persistAwardStmts, type AwardEvent, type StatsRow } from './achievements';
import {
  afterWin,
  lostStatsStmt,
  mirrorUpsertStmt,
  roundEndMirrorStmt,
  startRunStmts,
  wonStatsStmts,
  type SessionRow,
} from './d1-mirror';
import {
  GRACE_MS,
  KEY_REGEX,
  ROUND_MS,
  TIMEOUT_MIN_ELAPSED_MS,
  advanceRound,
  applyGuess,
  newRun,
  parseIdList,
  pickRandomMovie,
  poolForRound,
  publicView,
  pushRecent,
  type Movie,
} from './game-logic';
import type { Env, GameState } from './types';

/**
 * One Durable Object per signed-in player (`idFromName(uid)`): the source of truth for the active
 * run. See docs/realtime/PLAN.md.
 *
 *  - A guess is pure in-memory work: it never touches D1, and over the WebSocket it doesn't touch
 *    storage either (see "Free-plan budget" below).
 *  - D1 is written once per round, when it ends. Round results go through an *outbox* stored in the
 *    object first, then flushed; a failed flush is retried from the alarm.
 *  - The alarm also ends a round at its deadline, so a run can't stay "active" after the player left.
 *  - Clients talk to it over a hibernatable WebSocket (primary) or via RPC from the HTTP routes
 *    (fallback, old app versions). Both run the same commands.
 *
 * Free-plan budget (100k storage rows written per day, account-wide). Everything durable is ONE
 * storage key, `state`, written once per round boundary (start, round end, next). What changes
 * between boundaries rides in the socket's attachment (`serializeAttachment`), which survives
 * hibernation and isn't a storage write:
 *  - `hot`: the guesses of the round in progress;
 *  - `done`: outbox entries already flushed to D1 (so a woken object doesn't flush them again);
 *  - `next`: the prefetched movie.
 * The constructor folds attachments back in after a wake. If the socket closes while `hot` is
 * unsaved, `webSocketClose` writes it, so disconnecting can never undo a wrong guess. Only an
 * object restart with the socket still open (a deploy) can lose a round's guesses: the round then
 * resumes from its start, with lives restored. Guesses over HTTP are written at once, as before.
 *
 * Concurrency: while the object awaits D1, other events can be delivered (input gates open on
 * external I/O). So state is always committed to storage *before* any D1 await, and the commands that
 * need D1 before they can decide (start, next without a prefetched movie, hydration) run inside
 * `blockConcurrencyWhile`. The guess path never awaits external I/O.
 */

/** Result of a command, as the HTTP routes return it (and the WS maps to `view`/`error`). */
export type GameResult =
  | { ok: true; view: GameView }
  | { ok: false; status: number; error: ApiErrorCode; extra?: Record<string, unknown> };

interface CommandResult {
  result: GameResult;
  /** Outbox entry recording the round this command ended (achievements are known once flushed). */
  endId?: string;
}

type PendingWrite =
  /** Written by earlier versions only (a round start no longer touches D1); still flushed if stored. */
  | { id: string; kind: 'round-start'; run: GameState }
  | { id: string; kind: 'round-end'; prev: GameState; next: GameState; timeout: boolean; at: number };

interface Meta {
  uid: string;
}

interface Retry {
  attempts: number;
  at: number;
}

/** Guesses of the round in progress that are not in storage yet. */
interface HotRound {
  sid: string;
  round: number;
  keys: string[];
  lives: number;
}

interface SocketInfo {
  uid: string;
  hot?: HotRound;
  /** Ids of flushed outbox entries that storage still lists. */
  done?: string[];
  next?: Movie;
}

/** Everything durable, as the single `state` storage key. */
interface Stored {
  meta: Meta | null;
  run: GameState | null;
  recent: number[];
  outbox: PendingWrite[];
  retry: Retry | null;
}

/** Keys used before everything moved into `state`: read once, deleted on the first write. */
const LEGACY_KEYS = ['meta', 'run', 'recent', 'next', 'outbox', 'retry'];

const RETRY_BACKOFF_MS = [5_000, 30_000, 300_000];
/** `WebSocket.readyState` of an open socket. */
const WS_OPEN = 1;
const MAX_FRAMES_PER_SECOND = 30;

const fail = (status: number, error: ApiErrorCode, extra?: Record<string, unknown>): GameResult => ({
  ok: false,
  status,
  error,
  ...(extra ? { extra } : {}),
});

export class PlayerGame extends DurableObject<Env> {
  private meta: Meta | null = null;
  private run: GameState | null = null;
  private recent: number[] = [];
  private nextMovie: Movie | null = null;
  private outbox: PendingWrite[] = [];
  private retry: Retry | null = null;

  /** Serialises outbox flushes. */
  private flushChain: Promise<void> = Promise.resolve();
  /** Achievements unlocked by flushed round-end entries, until the command that ended the round reads them. */
  private readonly unlocked = new Map<string, string[]>();
  /** Per-socket frame counters (in memory: reset if the object hibernates, which is fine). */
  private readonly frames = new WeakMap<WebSocket, { second: number; count: number }>();

  /** The run has guesses that only the socket attachments hold (not in storage yet). */
  private dirty = false;
  /** Flushed outbox entries that storage still lists (cleared by the next `persist`). */
  private done: string[] = [];
  /** The storage still has the pre-`state` keys. */
  private legacy = false;
  /** The alarm time this instance last set (null: unknown, e.g. after a wake). */
  private alarmAt: number | null = null;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    // Answered by the runtime without waking the object (and without billing duration).
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair(WS_PING, WS_PONG));
    void ctx.blockConcurrencyWhile(() => this.load());
  }

  /** Loads storage (either layout) and folds in what the sockets' attachments hold. */
  private async load(): Promise<void> {
    const { storage } = this.ctx;
    const state = await storage.get<Stored>('state');
    if (state) {
      this.meta = state.meta;
      this.run = state.run;
      this.recent = state.recent;
      this.outbox = state.outbox;
      this.retry = state.retry;
    } else {
      const stored = await storage.get(LEGACY_KEYS);
      this.legacy = stored.size > 0;
      this.meta = (stored.get('meta') as Meta | undefined) ?? null;
      this.run = (stored.get('run') as GameState | undefined) ?? null;
      this.recent = (stored.get('recent') as number[] | undefined) ?? [];
      this.nextMovie = (stored.get('next') as Movie | undefined) ?? null;
      this.outbox = (stored.get('outbox') as PendingWrite[] | undefined) ?? [];
      this.retry = (stored.get('retry') as Retry | undefined) ?? null;
    }
    for (const ws of this.ctx.getWebSockets()) this.recover(ws);
  }

  // =====================================================================================
  // RPC (HTTP fallback routes).
  // =====================================================================================

  /** New run. Another device's open socket is closed: this run supersedes whatever it was showing. */
  async start(uid: string): Promise<GameResult> {
    const { result } = await this.cmdStart(uid);
    if (result.ok) this.closeSockets(WS_CLOSE.REPLACED, 'replaced');
    return result;
  }

  async guess(uid: string, sessionId: string, key: string): Promise<GameResult> {
    return this.settle(await this.cmdGuess(uid, sessionId, key));
  }

  async timeout(uid: string, sessionId: string): Promise<GameResult> {
    return this.settle(await this.cmdTimeout(uid, sessionId));
  }

  async next(uid: string, sessionId: string): Promise<GameResult> {
    return this.settle(await this.cmdNext(uid, sessionId));
  }

  /** Account deletion: drop everything and disconnect. */
  async destroy(): Promise<void> {
    this.closeSockets(WS_CLOSE.DELETED, 'deleted');
    await this.ctx.storage.deleteAlarm();
    await this.ctx.storage.deleteAll();
    this.meta = null;
    this.run = null;
    this.recent = [];
    this.nextMovie = null;
    this.outbox = [];
    this.retry = null;
    this.unlocked.clear();
    this.dirty = false;
    this.done = [];
    this.legacy = false;
    this.alarmAt = null;
  }

  /**
   * HTTP waits for the round result to be recorded so the response can carry `newAchievements`
   * (as the legacy routes did).
   */
  private async settle({ result, endId }: CommandResult): Promise<GameResult> {
    if (!this.outbox.length) return result;
    await this.flush();
    if (result.ok && endId) {
      const ids = this.takeUnlocked(endId);
      if (ids.length) return { ok: true, view: { ...result.view, newAchievements: ids } };
    }
    return result;
  }

  // =====================================================================================
  // WebSocket (hibernatable)
  // =====================================================================================

  async fetch(request: Request): Promise<Response> {
    const uid = request.headers.get('x-hangman-uid');
    if (request.headers.get('Upgrade')?.toLowerCase() !== 'websocket' || !uid) {
      return new Response('Expected a WebSocket upgrade', { status: 426 });
    }
    // One live socket per player: a newer connection replaces any older one. Its attachment may
    // hold the only copy of the round's guesses: save them first.
    if (this.dirty) await this.persist();
    this.closeSockets(WS_CLOSE.REPLACED, 'replaced');
    const { 0: client, 1: server } = new WebSocketPair();
    this.ctx.acceptWebSocket(server);
    server.serializeAttachment(this.attachment(uid));
    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(ws: WebSocket, message: string | ArrayBuffer): Promise<void> {
    if (this.rateLimited(ws)) {
      ws.close(WS_CLOSE.RATE_LIMITED, 'rate limited');
      return;
    }
    const info = ws.deserializeAttachment() as SocketInfo | null;
    const msg = parseClientMessage(message);
    if (!info?.uid || !msg) return send(ws, { t: 'error', code: 'INVALID_MESSAGE' });
    const { uid } = info;
    const rid = 'rid' in msg ? msg.rid : undefined;

    try {
      switch (msg.t) {
        case 'hello': {
          if (msg.v !== REALTIME_PROTOCOL_VERSION) {
            ws.close(WS_CLOSE.UNSUPPORTED, 'unsupported protocol version');
            return;
          }
          await this.ensure(uid);
          return send(ws, this.run ? { t: 'view', view: this.view(this.run) } : { t: 'idle' });
        }
        case 'start': {
          const { result } = await this.cmdStart(uid);
          if (result.ok) this.closeSockets(WS_CLOSE.REPLACED, 'replaced', ws);
          return send(ws, toMessage(result, rid));
        }
        case 'guess':
          return await this.reply(ws, await this.cmdGuess(uid, null, msg.key, true), rid);
        case 'timeout':
          return await this.reply(ws, await this.cmdTimeout(uid, null), rid);
        case 'next':
          return await this.reply(ws, await this.cmdNext(uid, null), rid);
      }
    } catch (err) {
      console.error('ws command', err);
      send(ws, { t: 'error', code: 'INTERNAL_ERROR', rid });
    }
  }

  async webSocketClose(ws: WebSocket, code: number): Promise<void> {
    this.recover(ws);
    // Complete the closing handshake (no-op if the runtime already did).
    try {
      ws.close(code === 1005 || code === 1006 ? 1000 : code, 'closing');
    } catch {
      /* already closed */
    }
    // Its attachment may have been the only copy of the round's guesses: keep them.
    if (this.dirty) await this.persist();
  }

  async webSocketError(ws: WebSocket): Promise<void> {
    await this.webSocketClose(ws, 1006);
  }

  /** Sends the result at once, then records the round (if it ended) and pushes its achievements. */
  private async reply(ws: WebSocket, { result, endId }: CommandResult, rid?: string): Promise<void> {
    send(ws, toMessage(result, rid));
    if (!this.outbox.length) return;
    await this.flush();
    if (endId) {
      const ids = this.takeUnlocked(endId);
      if (ids.length) send(ws, { t: 'achievements', ids });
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

  private closeSockets(code: number, reason: string, except?: WebSocket) {
    for (const ws of this.ctx.getWebSockets()) {
      if (ws === except) continue;
      try {
        ws.close(code, reason);
      } catch {
        /* already closing */
      }
    }
  }

  private broadcast(msg: ServerMessage) {
    for (const ws of this.ctx.getWebSockets()) send(ws, msg);
  }

  // =====================================================================================
  // Alarm: round deadline + outbox retry
  // =====================================================================================

  async alarm(): Promise<void> {
    this.alarmAt = null; // fired: nothing is scheduled now
    const run = this.run;
    if (run?.status === 'active' && Date.now() >= deadlineOf(run)) {
      const next: GameState = { ...run, status: 'lost' };
      const endId = this.enqueue({ kind: 'round-end', prev: run, next, timeout: true, at: Date.now() });
      this.run = next;
      await this.persist();
      this.broadcast({ t: 'view', view: this.view(next, { outcome: 'timeout' }) });
      await this.flush();
      const ids = this.takeUnlocked(endId);
      if (ids.length) this.broadcast({ t: 'achievements', ids });
    } else if (this.outbox.length) {
      await this.flush();
    }
    // Anything unlocked by a retried flush whose request is long gone: show it to whoever is connected.
    for (const [id, ids] of this.unlocked) {
      this.unlocked.delete(id);
      this.broadcast({ t: 'achievements', ids });
    }
    await this.scheduleAlarm();
  }

  /**
   * Sets the alarm for the active round's deadline (or an outbox retry). Each set is a storage write,
   * so it only sets a new time: an alarm that is no longer needed is left to fire and do nothing,
   * which costs no write.
   */
  private async scheduleAlarm(): Promise<void> {
    const times: number[] = [];
    if (this.run?.status === 'active') times.push(deadlineOf(this.run));
    if (this.outbox.length && this.retry) times.push(this.retry.at);
    if (!times.length) return;
    const at = Math.min(...times);
    if (at === this.alarmAt) return;
    await this.ctx.storage.setAlarm(at);
    this.alarmAt = at;
  }

  // =====================================================================================
  // Storage and socket attachments (see "Free-plan budget" above)
  // =====================================================================================

  /** Writes everything durable as the one `state` key. */
  private async persist(): Promise<void> {
    const state: Stored = { meta: this.meta, run: this.run, recent: this.recent, outbox: this.outbox, retry: this.retry };
    await this.ctx.storage.put('state', state);
    this.dirty = false;
    this.done = [];
    if (this.legacy) {
      this.legacy = false;
      await this.ctx.storage.delete(LEGACY_KEYS);
    }
    this.syncSockets();
  }

  /** What a socket's attachment holds now: whatever storage doesn't. */
  private attachment(uid: string): SocketInfo {
    const run = this.run;
    const info: SocketInfo = { uid };
    if (this.dirty && run?.status === 'active') {
      info.hot = { sid: run.sessionId, round: run.round, keys: run.guessedKeys, lives: run.lives };
    }
    if (this.done.length) info.done = this.done;
    if (this.nextMovie) info.next = this.nextMovie;
    return info;
  }

  /**
   * Copies the unsaved state into every socket's attachment. Returns false if it doesn't fit (the
   * runtime caps attachments at 2 KB), in which case the caller writes storage instead.
   */
  private syncSockets(): boolean {
    for (const ws of this.ctx.getWebSockets()) {
      if (ws.readyState !== WS_OPEN) continue; // closing: its close handler saves what it held
      const info = ws.deserializeAttachment() as SocketInfo | null;
      if (!info?.uid) continue;
      try {
        ws.serializeAttachment(this.attachment(info.uid));
      } catch (err) {
        console.error('attachment', err);
        return false;
      }
    }
    return true;
  }

  /** Folds a socket's attachment back into memory (after a wake, or as the socket closes). */
  private recover(ws: WebSocket) {
    const info = ws.deserializeAttachment() as SocketInfo | null;
    if (!info) return;
    const run = this.run;
    const hot = info.hot;
    if (
      hot &&
      run?.status === 'active' &&
      run.sessionId === hot.sid &&
      run.round === hot.round &&
      hot.keys.length > run.guessedKeys.length
    ) {
      this.run = { ...run, guessedKeys: hot.keys, lives: hot.lives };
      this.dirty = true;
    }
    if (info.done?.length) {
      const done = new Set(info.done);
      this.outbox = this.outbox.filter((e) => !done.has(e.id));
      this.done = [...new Set([...this.done, ...info.done])];
    }
    if (info.next && !this.nextMovie) this.nextMovie = info.next;
  }

  // =====================================================================================
  // Commands
  // =====================================================================================

  private async cmdStart(uid: string): Promise<CommandResult> {
    return this.ctx.blockConcurrencyWhile(async () => {
      try {
        await this.hydrate(uid);
        // Earlier results must land before the mirror row is replaced (their guard is the session id).
        if (this.outbox.length) await this.flush();
        if (this.outbox.length) return { result: fail(503, 'INTERNAL_ERROR') };

        const db = this.env.DB;
        const now = Date.now();
        const pool = poolForRound(1);
        const prefetched = await this.usablePrefetch(this.recent, pool);
        const movie = prefetched ?? (await pickRandomMovie(db, this.recent, pool));
        const state = newRun(movie, now);
        const recent = pushRecent(this.recent, movie.id);

        const [priorRes, statsRes] = await db.batch(startRunStmts(db, uid, now));
        const prior = priorRes.results[0] as { createdAt: number; lastActiveAt: number } | undefined;
        if (!prior) {
          // No profile (never created, or deleted): nothing was written.
          await this.forget();
          return { result: fail(403, 'PROFILE_REQUIRED') };
        }

        this.meta = { uid };
        this.run = state;
        this.recent = recent;
        this.nextMovie = null;
        await this.persist();
        await this.scheduleAlarm();
        this.prefetch();

        const stats = statsRes.results[0] as StatsRow | undefined;
        const unlocked = await this.award(
          uid,
          stats,
          { kind: 'start', now, createdAt: prior.createdAt, lastActiveAt: prior.lastActiveAt },
          now,
        );
        return {
          result: this.ok(state, {
            ...(stats ? { lifetime: { roundsWon: stats.rounds_won, highscore: stats.highscore } } : {}),
            ...(unlocked.length ? { newAchievements: unlocked } : {}),
          }),
        };
      } catch (err) {
        if (err instanceof Error && err.message === 'NO_MOVIES') return { result: fail(503, 'NO_MOVIES') };
        console.error('start', err);
        return { result: fail(500, 'INTERNAL_ERROR') };
      }
    });
  }

  /**
   * `sessionId` null = the socket's current run. `viaSocket`: a guess that doesn't end the round is
   * kept in the socket attachment instead of storage (see "Free-plan budget").
   */
  private async cmdGuess(uid: string, sessionId: string | null, rawKey: unknown, viaSocket = false): Promise<CommandResult> {
    const key = typeof rawKey === 'string' ? rawKey.toLowerCase() : '';
    if (!KEY_REGEX.test(key)) return { result: fail(400, 'INVALID_KEY') };
    const checked = await this.current(uid, sessionId);
    if ('result' in checked) return checked;
    const prev = checked.run;
    if (prev.status !== 'active') {
      return { result: fail(409, 'ROUND_NOT_ACTIVE', { ...this.view(prev) }) };
    }

    const now = Date.now();
    const { state: next, outcome } = applyGuess(prev, key, now);
    if (outcome === 'repeat') return { result: this.ok(prev, { outcome, key }) };

    this.run = next;
    let endId: string | undefined;
    if (next.status !== 'active') {
      endId = this.enqueue({ kind: 'round-end', prev, next, timeout: outcome === 'timeout', at: now });
      await this.persist();
    } else {
      this.dirty = true;
      if (!viaSocket || !this.syncSockets()) await this.persist();
    }
    return { result: this.ok(next, { outcome, key }), endId };
  }

  private async cmdTimeout(uid: string, sessionId: string | null): Promise<CommandResult> {
    const checked = await this.current(uid, sessionId);
    if ('result' in checked) return checked;
    const prev = checked.run;
    if (prev.status === 'lost') return { result: this.ok(prev) }; // idempotent
    if (prev.status !== 'active') return { result: fail(409, 'ROUND_NOT_ACTIVE') };

    const now = Date.now();
    const elapsed = now - prev.roundStartedAt;
    if (elapsed < TIMEOUT_MIN_ELAPSED_MS) {
      return { result: fail(409, 'TOO_EARLY', { retryAfterMs: TIMEOUT_MIN_ELAPSED_MS - elapsed }) };
    }
    const next: GameState = { ...prev, status: 'lost' };
    const endId = this.enqueue({ kind: 'round-end', prev, next, timeout: true, at: now });
    this.run = next;
    await this.persist();
    return { result: this.ok(next, { outcome: 'timeout' }), endId };
  }

  private async cmdNext(uid: string, sessionId: string | null): Promise<CommandResult> {
    return this.ctx.blockConcurrencyWhile(async () => {
      try {
        await this.hydrate(uid); // already inside blockConcurrencyWhile, so don't let current() open another
        const checked = await this.current(uid, sessionId, true);
        if ('result' in checked) return checked;
        const prev = checked.run;
        if (prev.status !== 'round_won') return { result: fail(409, 'ROUND_NOT_WON') };

        const excluded = new Set([...prev.usedMovieIds, ...this.recent]);
        const pool = poolForRound(prev.round + 1);
        const prefetched = await this.usablePrefetch(excluded, pool);
        const movie = prefetched ?? (await pickRandomMovie(this.env.DB, excluded, pool));
        const next = advanceRound(prev, movie, Date.now());
        const recent = pushRecent(this.recent, movie.id);

        this.run = next;
        this.recent = recent;
        this.nextMovie = null;
        await this.persist();
        await this.scheduleAlarm();
        this.prefetch();
        return { result: this.ok(next) };
      } catch (err) {
        if (err instanceof Error && err.message === 'NO_MOVIES') return { result: fail(503, 'NO_MOVIES') };
        console.error('next', err);
        return { result: fail(500, 'INTERNAL_ERROR') };
      }
    });
  }

  /** The run a command applies to, or the error the legacy routes returned. */
  private async current(
    uid: string,
    sessionId: string | null,
    hydrated = false,
  ): Promise<{ run: GameState } | CommandResult> {
    if (hydrated) this.checkUid(uid);
    else await this.ensure(uid);
    const run = this.run;
    if (!run) return { result: fail(404, 'NO_SESSION') };
    if (sessionId !== null && run.sessionId !== sessionId) return { result: fail(409, 'SESSION_MISMATCH') };
    return { run };
  }

  private ok(state: GameState, extra: Partial<GameView> = {}): GameResult {
    return { ok: true, view: this.view(state, extra) };
  }

  private view(state: GameState, extra: Partial<GameView> = {}): GameView {
    return { ...publicView(state, Date.now()), ...extra, sessionId: state.sessionId };
  }

  // =====================================================================================
  // Hydration (first use of this object), prefetch
  // =====================================================================================

  /** Loads the player's existing D1 run once, so a run in progress at deploy time carries on. */
  private async ensure(uid: string): Promise<void> {
    if (this.meta) return this.checkUid(uid);
    await this.ctx.blockConcurrencyWhile(async () => {
      try {
        await this.hydrate(uid);
      } catch (err) {
        console.error('hydrate', err); // retried on the next command
      }
    });
  }

  /** Must run inside `blockConcurrencyWhile`. A no-op once hydrated. */
  private async hydrate(uid: string): Promise<void> {
    if (this.meta) return this.checkUid(uid);
    const row = await this.env.DB.prepare(
      `SELECT u.recent_movie_ids AS recent, g.*
         FROM users u LEFT JOIN game_sessions g ON g.uid = u.uid WHERE u.uid = ?`,
    )
      .bind(uid)
      .first<Partial<SessionRow> & { recent: string }>();
    if (!row) return; // no profile yet: hydrate again next time
    this.meta = { uid };
    this.recent = parseIdList(row.recent);
    this.run = row.session_id ? rowToState(row as SessionRow) : null;
    await this.persist();
    await this.scheduleAlarm();
  }

  private checkUid(uid: string) {
    // idFromName(uid) makes this impossible unless the routing is broken; never mix two players' state.
    if (this.meta && this.meta.uid !== uid) throw new Error('PlayerGame uid mismatch');
  }

  private async forget() {
    this.meta = null;
    await this.persist();
  }

  /**
   * The prefetched movie, if it is still in the catalogue. A catalogue import can retire and delete
   * movies after they were prefetched (the stored copy outlives it), and a deleted id would break the
   * game_sessions foreign key on every later start. One primary-key read; a stale copy is dropped
   * and the caller picks a fresh movie. Returns the current row, so title/year/genres are fresh too.
   * It must also be in this round's pool (`poolForRound`): a run that ended leaves behind the movie
   * prefetched for its next round, which may come from the whole catalogue, and the next run starts
   * at round 1.
   */
  private async usablePrefetch(excluded: Iterable<number>, poolSize: number | null): Promise<Movie | null> {
    const stored = this.nextMovie;
    if (!stored) return null;
    if (!new Set(excluded).has(stored.id)) {
      const sql = 'SELECT id, title, year, genres FROM movies WHERE id = ? AND is_active = 1';
      const row = await (poolSize === null
        ? this.env.DB.prepare(sql).bind(stored.id)
        : this.env.DB.prepare(`${sql} AND pick_no <= ?`).bind(stored.id, poolSize)
      ).first<Movie>();
      if (row) return row;
    }
    // Stale (or already used): forget it so it cannot be offered again.
    this.nextMovie = null;
    this.syncSockets();
    return null;
  }

  /** Picks the next round's movie in the background, so `next` never waits on D1. */
  private prefetch() {
    const run = this.run;
    if (!run) return;
    const excluded = [...run.usedMovieIds, ...this.recent];
    this.ctx.waitUntil(
      (async () => {
        try {
          const movie = await pickRandomMovie(this.env.DB, excluded, poolForRound(run.round + 1));
          if (this.run?.sessionId !== run.sessionId || this.run.round !== run.round) return; // superseded
          // Kept in memory and the socket attachment only: if both are lost, `next` picks on demand.
          this.nextMovie = movie;
          this.syncSockets();
        } catch (err) {
          console.error('prefetch', err); // next() falls back to picking on demand
        }
      })(),
    );
  }

  // =====================================================================================
  // Outbox
  // =====================================================================================

  private enqueue(entry: Omit<Extract<PendingWrite, { kind: 'round-start' }>, 'id'>): string;
  private enqueue(entry: Omit<Extract<PendingWrite, { kind: 'round-end' }>, 'id'>): string;
  private enqueue(entry: Omit<PendingWrite, 'id'>): string {
    const id = crypto.randomUUID();
    this.outbox.push({ ...entry, id } as PendingWrite);
    return id;
  }

  private takeUnlocked(id: string): string[] {
    const ids = this.unlocked.get(id) ?? [];
    this.unlocked.delete(id);
    return ids;
  }

  /** Flushes the outbox (serialised). Never throws: failures schedule a retry. */
  private flush(): Promise<void> {
    const run = this.flushChain.then(() => this.drain());
    this.flushChain = run;
    return run;
  }

  /** Writes outbox entries to D1 in order, stopping at the first failure. Never throws. */
  private async drain(): Promise<void> {
    while (this.outbox.length) {
      const entry = this.outbox[0];
      let ids: string[];
      try {
        ids = await this.write(entry);
      } catch (err) {
        console.error('outbox flush', err);
        const attempts = (this.retry?.attempts ?? 0) + 1;
        this.retry = { attempts, at: Date.now() + RETRY_BACKOFF_MS[Math.min(attempts, RETRY_BACKOFF_MS.length) - 1] };
        await this.persist();
        await this.scheduleAlarm();
        return;
      }
      if (this.outbox[0]?.id === entry.id) this.outbox.shift();
      // Storage still lists the entry until the next boundary write; the socket attachment says it's
      // done. Should both be lost, re-flushing it is a no-op (every statement is guarded).
      this.done.push(entry.id);
      this.syncSockets();
      if (ids.length) this.unlocked.set(entry.id, ids);
    }
    if (this.retry) {
      this.retry = null;
      await this.persist();
    }
  }

  private async write(entry: PendingWrite): Promise<string[]> {
    const db = this.env.DB;
    const uid = this.meta?.uid;
    if (!uid) return []; // forgotten (account deleted): drop
    if (entry.kind === 'round-start') {
      await mirrorUpsertStmt(db, uid, entry.run).run();
      return [];
    }
    const { prev, next, timeout, at } = entry;
    const won = next.status === 'round_won';
    const statsStmts = (guarded: boolean) =>
      won ? wonStatsStmts(db, uid, next.score, at, guarded) : [lostStatsStmt(db, uid, at, guarded)];
    /** The statistics row after this round, from the first stats statement's RETURNING. */
    const rowAfter = (res: D1Result): StatsRow | undefined => {
      const row = res.results[0] as StatsRow | undefined;
      return row && won ? afterWin(row, next.score) : row;
    };
    const ev: AwardEvent = won ? { kind: 'won', prev, next, now: at } : { kind: 'lost', next, timeout };
    let mirror: D1Result;
    let statsRes: D1Result;
    try {
      [mirror, statsRes] = await db.batch([roundEndMirrorStmt(db, uid, next), ...statsStmts(true)]);
    } catch (err) {
      if (!(err instanceof Error && err.message.includes('FOREIGN KEY'))) throw err;
      // A catalogue import removed this round's movie mid-round: record the result without the mirror.
      [statsRes] = await db.batch(statsStmts(false));
      return this.award(uid, rowAfter(statsRes), ev, at);
    }
    if (mirror.meta.changes !== 1) return []; // already recorded (a retried flush) or the profile is gone
    return this.award(uid, rowAfter(statsRes), ev, at);
  }

  private async award(uid: string, row: StatsRow | undefined, ev: AwardEvent, now: number): Promise<string[]> {
    if (!row) return [];
    const award = evaluateAchievements(row, ev);
    if (!award) return [];
    try {
      await this.env.DB.batch(persistAwardStmts(this.env.DB, uid, award, now));
    } catch (err) {
      // Idempotent and guarded: the next scoring event re-evaluates and re-awards.
      console.error('achievements', err);
    }
    return award.ids;
  }
}

/** A `game_sessions` row (a run in progress before this object existed) as game state. */
function rowToState(r: SessionRow): GameState {
  return {
    sessionId: r.session_id,
    movieId: r.movie_id,
    title: r.title,
    year: r.movie_year ?? null,
    genres: r.movie_genres ?? null,
    round: r.round,
    score: r.score,
    lives: r.lives,
    revealedKey: r.revealed_key,
    guessedKeys: JSON.parse(r.guessed_keys) as string[],
    usedMovieIds: parseIdList(r.used_movie_ids),
    roundStartedAt: r.round_started_at,
    status: r.status,
  };
}

function deadlineOf(run: GameState): number {
  return run.roundStartedAt + ROUND_MS + GRACE_MS;
}

export function send(ws: WebSocket, msg: ServerMessage) {
  try {
    ws.send(JSON.stringify(msg));
  } catch {
    /* socket closed meanwhile: the client resyncs with `hello` */
  }
}

export function toMessage(result: GameResult, rid?: string): ServerMessage {
  const withRid = rid ? { rid } : {};
  if (result.ok) return { t: 'view', view: result.view, ...withRid };
  const extra = result.extra ?? {};
  const { retryAfterMs, ...rest } = extra as { retryAfterMs?: number } & Record<string, unknown>;
  return {
    t: 'error',
    code: result.error,
    ...withRid,
    ...(typeof retryAfterMs === 'number' ? { retryAfterMs } : {}),
    // ROUND_NOT_ACTIVE carries the view of the finished round (same as the HTTP body).
    ...('status' in rest ? { view: rest as unknown as GameView } : {}),
  };
}

/** Frames are tiny; only a guest `hello` carries a state token (a few KB at most, for a long run). */
const MAX_FRAME = 512;
const MAX_HELLO_FRAME = 8_192;

export function parseClientMessage(raw: string | ArrayBuffer): ClientMessage | null {
  if (typeof raw !== 'string' || raw.length > MAX_HELLO_FRAME) return null;
  let msg: unknown;
  try {
    msg = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!msg || typeof msg !== 'object') return null;
  const m = msg as Record<string, unknown>;
  if (raw.length > MAX_FRAME && m.t !== 'hello') return null;
  if (m.rid !== undefined && (typeof m.rid !== 'string' || m.rid.length > 64)) return null;
  switch (m.t) {
    case 'hello':
      if (m.token !== undefined && typeof m.token !== 'string') return null;
      return typeof m.v === 'number' ? (m as ClientMessage) : null;
    case 'guess':
      return typeof m.key === 'string' ? (m as ClientMessage) : null;
    case 'start':
    case 'timeout':
    case 'next':
      return m as ClientMessage;
    default:
      return null;
  }
}

import {
  isDuelRounds,
  isRoomCode,
  randomRoomCode,
  usernameProblem,
  type ApiErrorCode,
  type DuelRounds,
  type GameView,
} from '@hangman/shared';
import { Hono, type Context } from 'hono';
import type { ContentfulStatusCode } from 'hono/utils/http-status';
import { evaluateAchievements, persistAwardStmts, type StatsRow } from './achievements';
import { buildOverview, parseTzOffset, searchPlayers } from './admin-insights';
import { optionalAuth, requireAdmin, requireAuth } from './auth';
import {
  TIMEOUT_MIN_ELAPSED_MS,
  KEY_REGEX,
  advanceRound,
  applyGuess,
  decryptGuestState,
  encryptGuestState,
  newRun,
  pickRandomMovie,
  poolForRound,
  publicView,
} from './game-logic';
import type { GameResult } from './player-game';
import { TICKET_TTL_S, issueTicket, verifyTicket } from './ticket';
import { ServerTiming, type AppEnv, type GameState } from './types';

type Ctx = Context<AppEnv>;

const app = new Hono<AppEnv>();

// Server-Timing on every API response (auth / d1 / do / total), visible in DevTools > Network > Timing.
app.use('/api/*', async (c, next) => {
  const timing = new ServerTiming();
  c.set('timing', timing);
  await next();
  if (c.res.status === 101) return;
  try {
    c.res.headers.set('Server-Timing', timing.header());
  } catch {
    /* immutable headers (e.g. a proxied response): skip */
  }
});

// No CORS: the site is served by this same Worker (same origin), and local dev proxies /api through `ng serve`.
// Browsers therefore block any other site from reading API responses.

app.onError((err, c) => {
  console.error(err);
  if (err instanceof Error && err.message === 'NO_MOVIES') return fail(c, 503, 'NO_MOVIES');
  return fail(c, 500, 'INTERNAL_ERROR');
});
app.notFound((c) => fail(c, 404, 'NOT_FOUND'));

function fail(c: Ctx, status: number, error: ApiErrorCode, extra: object = {}) {
  return c.json({ error, ...extra }, status as ContentfulStatusCode);
}

async function readJson(c: Ctx): Promise<Record<string, unknown>> {
  try {
    const body = await c.req.json();
    return body && typeof body === 'object' ? (body as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

function isConstraint(err: unknown, needle: string): boolean {
  return err instanceof Error && err.message.includes(needle);
}

// ---------------------------------------------------------------------------
// Usernames
// ---------------------------------------------------------------------------
// Format + reserved-name rules live in @hangman/shared (`usernameProblem`), shared with the apps.

function cleanName(v: unknown): string | null {
  if (typeof v !== 'string') return null;
  const t = v.trim().slice(0, 50);
  return t.length ? t : null;
}

// ---------------------------------------------------------------------------
// Leaderboard (public, edge-cached 30s)
// ---------------------------------------------------------------------------
const LEADERBOARD_TTL_S = 30;
let leaderboardMemo: { body: string; expiresAt: number } | null = null;

function leaderboardCacheKey(c: Ctx): Request {
  return new Request(new URL('/api/leaderboard', c.req.url).toString());
}

async function purgeLeaderboard(c: Ctx): Promise<void> {
  leaderboardMemo = null;
  await caches.default.delete(leaderboardCacheKey(c));
}

app.get('/api/leaderboard', async (c) => {
  const headers = { 'content-type': 'application/json', 'cache-control': `public, max-age=${LEADERBOARD_TTL_S}` };
  const now = Date.now();
  // Isolate memo first: caches.default is a no-op on *.workers.dev.
  if (leaderboardMemo && leaderboardMemo.expiresAt > now) return new Response(leaderboardMemo.body, { headers });

  const cacheKey = leaderboardCacheKey(c);
  const cached = await caches.default.match(cacheKey);
  if (cached) return new Response(cached.body, { headers });

  const { results } = await c.env.DB.prepare(
    `SELECT u.username, s.highscore, s.games_played AS gamesPlayed,
            s.rounds_won AS roundsWon, s.best_streak AS bestStreak,
            s.achievement_count AS achievements
       FROM statistics s JOIN users u ON u.uid = s.uid
      WHERE s.highscore > 0
      ORDER BY s.highscore DESC, s.best_streak DESC
      LIMIT 50`,
  ).all();
  const body = JSON.stringify(results);
  leaderboardMemo = { body, expiresAt: now + LEADERBOARD_TTL_S * 1000 };
  c.executionCtx.waitUntil(caches.default.put(cacheKey, new Response(body, { headers })));
  return new Response(body, { headers });
});

// ---------------------------------------------------------------------------
// Users & profile
// ---------------------------------------------------------------------------
app.get('/api/users/check-username', async (c) => {
  const username = c.req.query('username');
  const problem = usernameProblem(username);
  if (problem) return c.json({ available: false, reason: problem });
  const row = await c.env.DB.prepare('SELECT 1 AS taken FROM users WHERE username = ?').bind(username).first();
  return c.json(row ? { available: false, reason: 'TAKEN' } : { available: true });
});

app.get('/api/me', requireAuth, async (c) => {
  const uid = c.get('authUser')!.uid;
  const row = await c.env.DB.prepare(
    'SELECT uid, username, first_name AS firstName, last_name AS lastName, role FROM users WHERE uid = ?',
  )
    .bind(uid)
    .first();
  if (!row) return fail(c, 404, 'PROFILE_REQUIRED');
  return c.json(row);
});

app.post('/api/profile', requireAuth, async (c) => {
  const uid = c.get('authUser')!.uid;
  const body = await readJson(c);
  const problem = usernameProblem(body.username);
  if (problem) return fail(c, 400, 'INVALID_USERNAME', { reason: problem });
  const username = body.username as string;
  const firstName = cleanName(body.firstName);
  const lastName = cleanName(body.lastName);
  const now = Date.now();
  try {
    await c.env.DB.batch([
      c.env.DB.prepare(
        'INSERT INTO users (uid, username, first_name, last_name, created_at) VALUES (?, ?, ?, ?, ?)',
      ).bind(uid, username, firstName, lastName, now),
      c.env.DB.prepare('INSERT INTO statistics (uid, updated_at) VALUES (?, ?)').bind(uid, now),
    ]);
  } catch (err) {
    if (isConstraint(err, 'users.username')) return fail(c, 409, 'USERNAME_TAKEN');
    if (isConstraint(err, 'users.uid') || isConstraint(err, 'statistics.uid')) return fail(c, 409, 'PROFILE_EXISTS');
    throw err;
  }
  return c.json({ uid, username, firstName, lastName, role: 'user' }, 201);
});

// Self-service account deletion (GDPR erasure). The client deletes the Firebase identity afterwards.
app.delete('/api/me', requireAuth, async (c) => {
  const uid = c.get('authUser')!.uid;
  // ON DELETE CASCADE removes statistics, game_sessions and user_achievements.
  const res = await c.env.DB.prepare('DELETE FROM users WHERE uid = ?').bind(uid).run();
  await destroyPlayer(c, uid);
  await purgeLeaderboard(c);
  return c.json({ deleted: res.meta.changes > 0 });
});

app.get('/api/me/stats', requireAuth, async (c) => {
  const uid = c.get('authUser')!.uid;
  const row = await c.env.DB.prepare(
    `SELECT u.username, u.first_name AS firstName, u.last_name AS lastName,
            s.highscore, s.games_played AS gamesPlayed,
            s.rounds_won AS roundsWon, s.current_streak AS currentStreak, s.best_streak AS bestStreak,
            s.achievement_count AS achievements,
            s.duels_played AS duelsPlayed, s.duels_won AS duelsWon,
            (SELECT COUNT(*) FROM statistics o WHERE o.highscore > s.highscore) + 1 AS rank
       FROM statistics s JOIN users u ON u.uid = s.uid
      WHERE s.uid = ?`,
  )
    .bind(uid)
    .first<Record<string, unknown> & { rank: number }>();
  if (!row) return fail(c, 404, 'PROFILE_REQUIRED');
  const { rank, ...statistics } = row;
  return c.json({ statistics, rank });
});

app.get('/api/me/achievements', requireAuth, async (c) => {
  const uid = c.get('authUser')!.uid;
  const { results } = await c.env.DB.prepare(
    'SELECT achievement_id AS id, unlocked_at AS unlockedAt FROM user_achievements WHERE uid = ?',
  )
    .bind(uid)
    .all();
  return c.json(results);
});

// ---------------------------------------------------------------------------
// Gameplay. A run's mode is fixed when it starts:
//  - guests: a stateless, encrypted `stateToken` echoed on every call, never saved (even if the
//    player signs in mid-run);
//  - signed-in players: the run lives in their PlayerGame Durable Object (docs/realtime/PLAN.md),
//    played over the game WebSocket or, as a fallback (and for old app versions), these routes.
// ---------------------------------------------------------------------------
const playerStub = (env: Ctx['env'], uid: string) => env.PLAYER.get(env.PLAYER.idFromName(uid));

/** The signed-in player whose run lives in their Durable Object, or null for a guest run. */
function playerUid(c: Ctx, body: Record<string, unknown>): string | null {
  if (typeof body.stateToken === 'string' && body.stateToken) return null;
  return c.get('authUser')?.uid ?? null;
}

async function viaPlayer(c: Ctx, uid: string, call: (stub: ReturnType<typeof playerStub>) => Promise<GameResult>) {
  const result = await c.get('timing').time('do', () => call(playerStub(c.env, uid)));
  return result.ok ? c.json(result.view) : fail(c, result.status, result.error, result.extra ?? {});
}

/** Routes a signed-in request that names its run (guess/timeout/next) to the player's object. */
function withSession(c: Ctx, uid: string, body: Record<string, unknown>, run: (sessionId: string) => (stub: ReturnType<typeof playerStub>) => Promise<GameResult>) {
  if (typeof body.sessionId !== 'string') return fail(c, 400, 'MISSING_SESSION');
  return viaPlayer(c, uid, run(body.sessionId));
}

async function destroyPlayer(c: Ctx, uid: string) {
  try {
    await playerStub(c.env, uid).destroy();
  } catch (err) {
    console.error('destroy player', err); // D1 rows are already gone; the object holds no PII beyond the run
  }
}

/** A guest's run from its token, or the error response. */
async function guestState(c: Ctx, body: Record<string, unknown>): Promise<GameState | Response> {
  if (typeof body.stateToken !== 'string' || !body.stateToken) return fail(c, 400, 'MISSING_STATE');
  try {
    return await decryptGuestState(body.stateToken, c.env.GAME_SECRET);
  } catch {
    return fail(c, 400, 'INVALID_STATE');
  }
}

/** Guest response: the view plus the next token (none once lost: replaying an old token gains nothing). */
async function guestRespond(c: Ctx, state: GameState, extra: Partial<GameView> = {}) {
  const body: GameView = { ...publicView(state, Date.now()), ...extra };
  if (state.status !== 'lost') body.stateToken = await encryptGuestState(state, c.env.GAME_SECRET);
  return c.json(body);
}

app.post('/api/games/start', optionalAuth, async (c) => {
  const user = c.get('authUser');
  if (user) return viaPlayer(c, user.uid, (p) => p.start(user.uid));
  return guestRespond(c, newRun(await pickRandomMovie(c.env.DB, [], poolForRound(1)), Date.now())); // 0 D1 writes
});

app.post('/api/games/guess', optionalAuth, async (c) => {
  const body = await readJson(c);
  const key = typeof body.key === 'string' ? body.key.toLowerCase() : '';
  if (!KEY_REGEX.test(key)) return fail(c, 400, 'INVALID_KEY');

  const uid = playerUid(c, body);
  if (uid) return withSession(c, uid, body, (sessionId) => (p) => p.guess(uid, sessionId, key));

  const prev = await guestState(c, body);
  if (prev instanceof Response) return prev;
  if (prev.status !== 'active') return fail(c, 409, 'ROUND_NOT_ACTIVE', publicView(prev, Date.now()));
  const { state: next, outcome } = applyGuess(prev, key, Date.now());
  return guestRespond(c, next, { outcome, key });
});

app.post('/api/games/timeout', optionalAuth, async (c) => {
  const body = await readJson(c);
  const uid = playerUid(c, body);
  if (uid) return withSession(c, uid, body, (sessionId) => (p) => p.timeout(uid, sessionId));

  const prev = await guestState(c, body);
  if (prev instanceof Response) return prev;
  if (prev.status === 'lost') return guestRespond(c, prev); // idempotent
  if (prev.status !== 'active') return fail(c, 409, 'ROUND_NOT_ACTIVE');
  const elapsed = Date.now() - prev.roundStartedAt;
  if (elapsed < TIMEOUT_MIN_ELAPSED_MS) {
    return fail(c, 409, 'TOO_EARLY', { retryAfterMs: TIMEOUT_MIN_ELAPSED_MS - elapsed });
  }
  return guestRespond(c, { ...prev, status: 'lost' }, { outcome: 'timeout' });
});

app.post('/api/games/next', optionalAuth, async (c) => {
  const body = await readJson(c);
  const uid = playerUid(c, body);
  if (uid) return withSession(c, uid, body, (sessionId) => (p) => p.next(uid, sessionId));

  const prev = await guestState(c, body);
  if (prev instanceof Response) return prev;
  if (prev.status !== 'round_won') return fail(c, 409, 'ROUND_NOT_WON');
  const movie = await pickRandomMovie(c.env.DB, prev.usedMovieIds, poolForRound(prev.round + 1));
  return guestRespond(c, advanceRound(prev, movie, Date.now()));
});

// ---------------------------------------------------------------------------
// Realtime: WebSocket to the player's Durable Object (docs/realtime/PLAN.md §6.8)
// ---------------------------------------------------------------------------
app.post('/api/games/ticket', requireAuth, async (c) => {
  const ticket = await issueTicket(c.get('authUser')!.uid, c.env.GAME_SECRET);
  return c.json({ ticket, expiresIn: TICKET_TTL_S });
});

/** Same-origin pages, local development and configured extra origins. Native apps send no Origin. */
function originAllowed(c: Ctx): boolean {
  const origin = c.req.header('Origin');
  if (!origin) return true;
  if (origin === new URL(c.req.url).origin) return true;
  try {
    const { hostname } = new URL(origin);
    if (hostname === 'localhost' || hostname === '127.0.0.1') return true;
  } catch {
    return false;
  }
  const extra = (c.env.WS_ALLOWED_ORIGINS ?? '').split(',').map((o) => o.trim());
  return extra.includes(origin);
}

app.get('/api/games/ws', async (c) => {
  if (c.req.header('Upgrade')?.toLowerCase() !== 'websocket') return fail(c, 426, 'INVALID_MESSAGE');
  if (!originAllowed(c)) return fail(c, 403, 'FORBIDDEN');
  let uid: string;
  try {
    uid = await verifyTicket(c.req.query('ticket') ?? '', c.env.GAME_SECRET);
  } catch {
    return fail(c, 401, 'INVALID_TICKET');
  }
  const headers = new Headers(c.req.raw.headers);
  headers.set('x-hangman-uid', uid); // set by us only: the DO is reachable solely through this binding
  return playerStub(c.env, uid).fetch(new Request(c.req.url, { headers }));
});

// ---------------------------------------------------------------------------
// Duels: one DuelRoom Durable Object per room code (docs/duel/PLAN.md)
// ---------------------------------------------------------------------------
const duelStub = (env: Ctx['env'], code: string) => env.DUEL.get(env.DUEL.idFromName(code));
const CREATE_ATTEMPTS = 5;

/** A uniform index in [0, n) (n = 32 divides 256, so a byte modulo n has no bias). */
const randomIndex = (n: number) => crypto.getRandomValues(new Uint8Array(1))[0]! % n;

app.post('/api/duels', requireAuth, async (c) => {
  const body = await readJson(c);
  if (!isDuelRounds(body.rounds)) return fail(c, 400, 'INVALID_ROUNDS');
  const uid = c.get('authUser')!.uid;
  for (let i = 0; i < CREATE_ATTEMPTS; i++) {
    const code = randomRoomCode(randomIndex);
    const outcome = await c.get('timing').time('do', () => duelStub(c.env, code).create(code, uid, body.rounds as DuelRounds));
    if (outcome === 'created') return c.json({ code }, 201);
    if (outcome === 'no-profile') return fail(c, 404, 'PROFILE_REQUIRED');
  }
  return fail(c, 503, 'INTERNAL_ERROR'); // ~1 in a billion per attempt: practically unreachable
});

/** Join errors (unknown room, full, locked) come as an `error` frame after the upgrade, not as HTTP. */
app.get('/api/duels/:code/ws', async (c) => {
  if (c.req.header('Upgrade')?.toLowerCase() !== 'websocket') return fail(c, 426, 'INVALID_MESSAGE');
  if (!originAllowed(c)) return fail(c, 403, 'FORBIDDEN');
  const code = c.req.param('code');
  if (!isRoomCode(code)) return fail(c, 404, 'ROOM_NOT_FOUND');
  let uid: string;
  try {
    uid = await verifyTicket(c.req.query('ticket') ?? '', c.env.GAME_SECRET);
  } catch {
    return fail(c, 401, 'INVALID_TICKET');
  }
  const headers = new Headers(c.req.raw.headers);
  headers.set('x-hangman-uid', uid); // set by us only: the DO is reachable solely through this binding
  return duelStub(c.env, code).fetch(new Request(c.req.url, { headers }));
});

// ---------------------------------------------------------------------------
// Admin
// ---------------------------------------------------------------------------
app.get('/api/admin/overview', requireAuth, requireAdmin, async (c) => {
  return c.json(await buildOverview(c.env.DB, parseTzOffset(c.req.query('tz'))));
});

app.get('/api/admin/users', requireAuth, requireAdmin, async (c) => {
  return c.json(
    await searchPlayers(c.env.DB, {
      q: c.req.query('q'),
      sort: c.req.query('sort'),
      offset: Number(c.req.query('offset') ?? 0),
    }),
  );
});

app.post('/api/admin/reset-stats', requireAuth, requireAdmin, async (c) => {
  const [res] = await c.env.DB.batch([
    c.env.DB.prepare(
      `UPDATE statistics SET highscore = 0, games_played = 0, rounds_won = 0,
         current_streak = 0, best_streak = 0, achievements = '0', achievement_count = 0,
         duels_played = 0, duels_won = 0, updated_at = ?`,
    ).bind(Date.now()),
    c.env.DB.prepare('DELETE FROM user_achievements'),
  ]);
  await purgeLeaderboard(c);
  return c.json({ reset: res.meta.changes });
});

/**
 * Awards the counter-based achievements (rounds, games, streaks, scores, averages, account age,
 * collector) that existing players already qualify for. Idempotent and resumable: processes one page
 * of users and returns `next` (pass it back as `?after=`) until it is null.
 */
const BACKFILL_PAGE = 200;
const BACKFILL_CHUNK = 40;
app.post('/api/admin/backfill-achievements', requireAuth, requireAdmin, async (c) => {
  const db = c.env.DB;
  const after = c.req.query('after') ?? '';
  const now = Date.now();
  const { results } = await db
    .prepare(
      `SELECT s.uid, u.created_at AS createdAt, s.games_played, s.rounds_won, s.current_streak, s.best_streak,
              s.highscore, s.achievements, s.achievement_count
         FROM statistics s JOIN users u ON u.uid = s.uid
        WHERE s.uid > ? ORDER BY s.uid LIMIT ?`,
    )
    .bind(after, BACKFILL_PAGE)
    .all<StatsRow & { uid: string; createdAt: number }>();

  const stmts: D1PreparedStatement[] = [];
  let awarded = 0;
  for (const row of results) {
    // lastActiveAt = now keeps the "comeback" achievements out of a backfill.
    const award = evaluateAchievements(row, { kind: 'start', now, createdAt: row.createdAt, lastActiveAt: now });
    if (!award) continue;
    awarded += award.ids.length;
    stmts.push(...persistAwardStmts(db, row.uid, award, now));
  }
  for (let i = 0; i < stmts.length; i += BACKFILL_CHUNK * 2) await db.batch(stmts.slice(i, i + BACKFILL_CHUNK * 2));

  await purgeLeaderboard(c);
  const next = results.length === BACKFILL_PAGE ? results[results.length - 1].uid : null;
  return c.json({ processed: results.length, awarded, next });
});

app.delete('/api/admin/users/:username', requireAuth, requireAdmin, async (c) => {
  const username = c.req.param('username');
  const target = await c.env.DB.prepare('SELECT uid FROM users WHERE username = ?')
    .bind(username)
    .first<{ uid: string }>();
  if (!target) return fail(c, 404, 'USER_NOT_FOUND');
  if (target.uid === c.get('authUser')!.uid) return fail(c, 400, 'CANNOT_DELETE_SELF');
  // ON DELETE CASCADE removes statistics, game_sessions and user_achievements.
  await c.env.DB.prepare('DELETE FROM users WHERE uid = ?').bind(target.uid).run();
  await destroyPlayer(c, target.uid);
  await purgeLeaderboard(c);
  return c.json({ deleted: username });
});

export default app;
export { PlayerGame } from './player-game';
export { DuelRoom } from './duel-room';

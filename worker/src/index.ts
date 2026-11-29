import { Hono, type Context } from 'hono';
import { cors } from 'hono/cors';
import type { ContentfulStatusCode } from 'hono/utils/http-status';
import { optionalAuth, requireAdmin, requireAuth } from './auth';
import {
  TIMEOUT_MIN_ELAPSED_MS,
  KEY_REGEX,
  advanceRound,
  applyGuess,
  decryptGuestState,
  encryptGuestState,
  newRun,
  parseIdList,
  pickRandomMovie,
  publicView,
  pushRecent,
} from './game-logic';
import { guardedUpdateStmt, loadSession, upsertSessionStmt } from './sessions';
import type { AppEnv, GameState } from './types';

type Ctx = Context<AppEnv>;

const app = new Hono<AppEnv>();

app.use(
  '/api/*',
  cors({
    origin: (origin, c: Ctx) => ([c.env.ALLOWED_ORIGIN, 'http://localhost:4200'].includes(origin) ? origin : null),
    allowHeaders: ['Authorization', 'Content-Type'],
    allowMethods: ['GET', 'POST', 'DELETE', 'OPTIONS'],
    maxAge: 86400,
  }),
);

app.onError((err, c) => {
  console.error(err);
  if (err instanceof Error && err.message === 'NO_MOVIES') return fail(c, 503, 'NO_MOVIES');
  return fail(c, 500, 'INTERNAL_ERROR');
});
app.notFound((c) => fail(c, 404, 'NOT_FOUND'));

function fail(c: Ctx, status: number, error: string, extra: Record<string, unknown> = {}) {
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
const USERNAME_RE = /^[a-zA-Z0-9_]{3,20}$/;
const RESERVED_USERNAMES = new Set([
  'admin', 'administrator', 'root', 'system', 'guest', 'moderator', 'mod', 'support',
  'staff', 'null', 'undefined', 'anonymous', 'hangman', 'api', 'me', 'official',
]);

function usernameProblem(username: unknown): string | null {
  if (typeof username !== 'string' || !USERNAME_RE.test(username)) return 'INVALID_FORMAT';
  if (RESERVED_USERNAMES.has(username.toLowerCase())) return 'RESERVED';
  return null;
}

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
    `SELECT u.username, s.highscore, s.highest_round AS highestRound, s.games_played AS gamesPlayed,
            s.rounds_won AS roundsWon, s.best_streak AS bestStreak
       FROM statistics s JOIN users u ON u.uid = s.uid
      WHERE s.highscore > 0
      ORDER BY s.highscore DESC, s.highest_round DESC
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

app.get('/api/me/stats', requireAuth, async (c) => {
  const uid = c.get('authUser')!.uid;
  const row = await c.env.DB.prepare(
    `SELECT u.username, u.first_name AS firstName, u.last_name AS lastName,
            s.highscore, s.highest_round AS highestRound, s.games_played AS gamesPlayed,
            s.rounds_won AS roundsWon, s.current_streak AS currentStreak, s.best_streak AS bestStreak,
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

// ---------------------------------------------------------------------------
// Gameplay
// ---------------------------------------------------------------------------
type LoadedGame =
  | { mode: 'guest'; state: GameState }
  | { mode: 'user'; uid: string; state: GameState; recentMovieIds: number[] };

/**
 * A run's mode is fixed when it starts: a `stateToken` means a stateless guest
 * run, which is never saved (even if the player signs in mid-run); otherwise the
 * run lives in D1 under the caller's uid and every result is recorded.
 */
async function loadGame(c: Ctx, body: Record<string, unknown>, withRecent = false): Promise<LoadedGame | Response> {
  if (typeof body.stateToken === 'string' && body.stateToken) {
    try {
      return { mode: 'guest', state: await decryptGuestState(body.stateToken, c.env.GAME_SECRET) };
    } catch {
      return fail(c, 400, 'INVALID_STATE');
    }
  }
  const user = c.get('authUser');
  if (!user) return fail(c, 400, 'MISSING_STATE');
  if (typeof body.sessionId !== 'string') return fail(c, 400, 'MISSING_SESSION');
  const loaded = await loadSession(c.env.DB, user.uid, withRecent);
  if (!loaded) return fail(c, 404, 'NO_SESSION');
  if (loaded.state.sessionId !== body.sessionId) return fail(c, 409, 'SESSION_MISMATCH');
  return { mode: 'user', uid: user.uid, ...loaded };
}

async function respond(c: Ctx, mode: LoadedGame['mode'], state: GameState, extra: Record<string, unknown> = {}) {
  const body: Record<string, unknown> = { ...publicView(state, Date.now()), ...extra };
  if (mode === 'guest') {
    // Guest results are never persisted, so replaying an old token gains nothing.
    if (state.status !== 'lost') body.stateToken = await encryptGuestState(state, c.env.GAME_SECRET);
  } else {
    body.sessionId = state.sessionId;
  }
  return c.json(body);
}

const streakResetIfChanged = (c: Ctx, uid: string, now: number) =>
  c.env.DB.prepare('UPDATE statistics SET current_streak = 0, updated_at = ? WHERE uid = ? AND changes() = 1').bind(
    now,
    uid,
  );

const recentUpdateIfChanged = (c: Ctx, uid: string, recent: number[]) =>
  c.env.DB.prepare('UPDATE users SET recent_movie_ids = ? WHERE uid = ? AND changes() = 1').bind(
    JSON.stringify(recent),
    uid,
  );

app.post('/api/games/start', optionalAuth, async (c) => {
  const user = c.get('authUser');
  const now = Date.now();
  if (!user) {
    const state = newRun(await pickRandomMovie(c.env.DB, []), now);
    return respond(c, 'guest', state); // 0 D1 writes
  }
  const profile = await c.env.DB.prepare('SELECT recent_movie_ids FROM users WHERE uid = ?')
    .bind(user.uid)
    .first<{ recent_movie_ids: string }>();
  if (!profile) return fail(c, 403, 'PROFILE_REQUIRED');
  const recent = parseIdList(profile.recent_movie_ids);
  const state = newRun(await pickRandomMovie(c.env.DB, recent), now);
  await c.env.DB.batch([
    upsertSessionStmt(c.env.DB, user.uid, state),
    c.env.DB.prepare(
      'UPDATE statistics SET games_played = games_played + 1, current_streak = 0, updated_at = ? WHERE uid = ?',
    ).bind(now, user.uid),
    c.env.DB.prepare('UPDATE users SET recent_movie_ids = ? WHERE uid = ?').bind(
      JSON.stringify(pushRecent(recent, state.movieId)),
      user.uid,
    ),
  ]);
  return respond(c, 'user', state);
});

app.post('/api/games/guess', optionalAuth, async (c) => {
  const body = await readJson(c);
  const key = typeof body.key === 'string' ? body.key.toLowerCase() : '';
  if (!KEY_REGEX.test(key)) return fail(c, 400, 'INVALID_KEY');

  const game = await loadGame(c, body);
  if (game instanceof Response) return game;
  const prev = game.state;
  if (prev.status !== 'active') return fail(c, 409, 'ROUND_NOT_ACTIVE', publicView(prev, Date.now()));

  const now = Date.now();
  const { state: next, outcome } = applyGuess(prev, key, now);

  if (game.mode === 'user' && outcome !== 'repeat') {
    const db = c.env.DB;
    const stmts = [guardedUpdateStmt(db, game.uid, prev, next)];
    if (next.status === 'round_won') {
      stmts.push(
        db
          .prepare(
            `UPDATE statistics SET
               rounds_won = rounds_won + 1,
               current_streak = current_streak + 1,
               best_streak = MAX(best_streak, current_streak + 1),
               highscore = MAX(highscore, ?),
               highest_round = MAX(highest_round, ?),
               updated_at = ?
             WHERE uid = ? AND changes() = 1`,
          )
          .bind(next.score, next.round, now, game.uid),
      );
    } else if (next.status === 'lost') {
      stmts.push(streakResetIfChanged(c, game.uid, now));
    }
    const [res] = await db.batch(stmts);
    if (res.meta.changes !== 1) return fail(c, 409, 'CONFLICT');
  }
  return respond(c, game.mode, next, { outcome, key });
});

app.post('/api/games/timeout', optionalAuth, async (c) => {
  const body = await readJson(c);
  const game = await loadGame(c, body);
  if (game instanceof Response) return game;
  const prev = game.state;
  if (prev.status === 'lost') return respond(c, game.mode, prev); // idempotent
  if (prev.status !== 'active') return fail(c, 409, 'ROUND_NOT_ACTIVE');

  const now = Date.now();
  const elapsed = now - prev.roundStartedAt;
  if (elapsed < TIMEOUT_MIN_ELAPSED_MS) {
    return fail(c, 409, 'TOO_EARLY', { retryAfterMs: TIMEOUT_MIN_ELAPSED_MS - elapsed });
  }
  const next: GameState = { ...prev, status: 'lost' };
  if (game.mode === 'user') {
    const [res] = await c.env.DB.batch([
      guardedUpdateStmt(c.env.DB, game.uid, prev, next),
      streakResetIfChanged(c, game.uid, now),
    ]);
    if (res.meta.changes !== 1) return fail(c, 409, 'CONFLICT');
  }
  return respond(c, game.mode, next, { outcome: 'timeout' });
});

app.post('/api/games/next', optionalAuth, async (c) => {
  const body = await readJson(c);
  const game = await loadGame(c, body, true);
  if (game instanceof Response) return game;
  const prev = game.state;
  if (prev.status !== 'round_won') return fail(c, 409, 'ROUND_NOT_WON');

  const recent = game.mode === 'user' ? game.recentMovieIds : [];
  const movie = await pickRandomMovie(c.env.DB, [...prev.usedMovieIds, ...recent]);
  const next = advanceRound(prev, movie, Date.now());
  if (game.mode === 'user') {
    const [res] = await c.env.DB.batch([
      guardedUpdateStmt(c.env.DB, game.uid, prev, next),
      recentUpdateIfChanged(c, game.uid, pushRecent(recent, movie.id)),
    ]);
    if (res.meta.changes !== 1) return fail(c, 409, 'CONFLICT');
  }
  return respond(c, game.mode, next);
});

// ---------------------------------------------------------------------------
// Admin
// ---------------------------------------------------------------------------
app.post('/api/admin/reset-stats', requireAuth, requireAdmin, async (c) => {
  const res = await c.env.DB.prepare(
    `UPDATE statistics SET highscore = 0, highest_round = 0, games_played = 0, rounds_won = 0,
       current_streak = 0, best_streak = 0, updated_at = ?`,
  )
    .bind(Date.now())
    .run();
  await purgeLeaderboard(c);
  return c.json({ reset: res.meta.changes });
});

app.delete('/api/admin/users/:username', requireAuth, requireAdmin, async (c) => {
  const username = c.req.param('username');
  const target = await c.env.DB.prepare('SELECT uid FROM users WHERE username = ?')
    .bind(username)
    .first<{ uid: string }>();
  if (!target) return fail(c, 404, 'USER_NOT_FOUND');
  if (target.uid === c.get('authUser')!.uid) return fail(c, 400, 'CANNOT_DELETE_SELF');
  // ON DELETE CASCADE removes statistics and game_sessions.
  await c.env.DB.prepare('DELETE FROM users WHERE uid = ?').bind(target.uid).run();
  await purgeLeaderboard(c);
  return c.json({ deleted: username });
});

export default app;

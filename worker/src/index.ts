import { usernameProblem, type ApiErrorCode, type GameView } from '@hangman/shared';
import { Hono, type Context } from 'hono';
import type { ContentfulStatusCode } from 'hono/utils/http-status';
import { STATS_RETURNING, evaluateAchievements, persistAwardStmts, type AwardEvent, type StatsRow } from './achievements';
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
  parseIdList,
  pickRandomMovie,
  publicView,
  pushRecent,
} from './game-logic';
import { guardedUpdateStmt, loadSession, upsertSessionStmt } from './sessions';
import type { AppEnv, GameState } from './types';

type Ctx = Context<AppEnv>;

const app = new Hono<AppEnv>();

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

async function respond(c: Ctx, mode: LoadedGame['mode'], state: GameState, extra: Partial<GameView> = {}) {
  const body: GameView = { ...publicView(state, Date.now()), ...extra };
  if (mode === 'guest') {
    // Guest results are never persisted, so replaying an old token gains nothing.
    if (state.status !== 'lost') body.stateToken = await encryptGuestState(state, c.env.GAME_SECRET);
  } else {
    body.sessionId = state.sessionId;
  }
  return c.json(body);
}

const streakResetIfChanged = (c: Ctx, uid: string, now: number) =>
  c.env.DB.prepare(
    `UPDATE statistics SET current_streak = 0, updated_at = ? WHERE uid = ? AND changes() = 1 ${STATS_RETURNING}`,
  ).bind(now, uid);

/**
 * Evaluates achievements from the row a scoring UPDATE just returned (no extra read). Returns the ids
 * to show the player; the write is deferred past the response and only happens on an actual unlock.
 */
function grantAchievements(
  c: Ctx,
  uid: string,
  statsRes: D1Result | undefined,
  ev: AwardEvent,
  now: number,
): string[] {
  const row = statsRes?.results?.[0] as StatsRow | undefined;
  if (!row) return [];
  const award = evaluateAchievements(row, ev);
  if (!award) return [];
  c.executionCtx.waitUntil(
    c.env.DB.batch(persistAwardStmts(c.env.DB, uid, award, now)).catch((err) => console.error('achievements', err)),
  );
  return award.ids;
}

const withAchievements = (ids: string[]) => (ids.length ? { newAchievements: ids } : {});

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
  const profile = await c.env.DB.prepare(
    `SELECT u.recent_movie_ids, u.created_at AS createdAt, s.updated_at AS lastActiveAt
       FROM users u JOIN statistics s ON s.uid = u.uid WHERE u.uid = ?`,
  )
    .bind(user.uid)
    .first<{ recent_movie_ids: string; createdAt: number; lastActiveAt: number }>();
  if (!profile) return fail(c, 403, 'PROFILE_REQUIRED');
  const recent = parseIdList(profile.recent_movie_ids);
  const state = newRun(await pickRandomMovie(c.env.DB, recent), now);
  const [, statsRes] = await c.env.DB.batch([
    upsertSessionStmt(c.env.DB, user.uid, state),
    c.env.DB.prepare(
      `UPDATE statistics SET games_played = games_played + 1, current_streak = 0, updated_at = ? WHERE uid = ? ${STATS_RETURNING}`,
    ).bind(now, user.uid),
    c.env.DB.prepare('UPDATE users SET recent_movie_ids = ? WHERE uid = ?').bind(
      JSON.stringify(pushRecent(recent, state.movieId)),
      user.uid,
    ),
  ]);
  const unlocked = grantAchievements(
    c,
    user.uid,
    statsRes,
    { kind: 'start', now, createdAt: profile.createdAt, lastActiveAt: profile.lastActiveAt },
    now,
  );
  return respond(c, 'user', state, withAchievements(unlocked));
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
  let unlocked: string[] = [];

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
               updated_at = ?
             WHERE uid = ? AND changes() = 1
             ${STATS_RETURNING}`,
          )
          .bind(next.score, now, game.uid),
      );
    } else if (next.status === 'lost') {
      stmts.push(streakResetIfChanged(c, game.uid, now));
    }
    const [res, statsRes] = await db.batch(stmts);
    if (res.meta.changes !== 1) return fail(c, 409, 'CONFLICT');
    if (next.status === 'round_won') {
      unlocked = grantAchievements(c, game.uid, statsRes, { kind: 'won', prev, next, now }, now);
    } else if (next.status === 'lost') {
      unlocked = grantAchievements(c, game.uid, statsRes, { kind: 'lost', next, timeout: outcome === 'timeout' }, now);
    }
  }
  return respond(c, game.mode, next, { outcome, key, ...withAchievements(unlocked) });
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
  let unlocked: string[] = [];
  if (game.mode === 'user') {
    const [res, statsRes] = await c.env.DB.batch([
      guardedUpdateStmt(c.env.DB, game.uid, prev, next),
      streakResetIfChanged(c, game.uid, now),
    ]);
    if (res.meta.changes !== 1) return fail(c, 409, 'CONFLICT');
    unlocked = grantAchievements(c, game.uid, statsRes, { kind: 'lost', next, timeout: true }, now);
  }
  return respond(c, game.mode, next, { outcome: 'timeout', ...withAchievements(unlocked) });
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
         current_streak = 0, best_streak = 0, achievements = '0', achievement_count = 0, updated_at = ?`,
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
  await purgeLeaderboard(c);
  return c.json({ deleted: username });
});

export default app;

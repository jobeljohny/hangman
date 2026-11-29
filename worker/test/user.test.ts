import { env } from 'cloudflare:test';
import { beforeAll, describe, expect, it } from 'vitest';
import { guardedUpdateStmt } from '../src/sessions';
import { call, createProfile, idToken, missingKeys, setupAuth, userSession, userStats, wrongKeysFor } from './helpers';

beforeAll(setupAuth);

async function playToWin(token: string, sessionId: string) {
  const s = await userSession(uidOf(token));
  let res: any;
  for (const key of missingKeys(s.title, JSON.parse(s.guessed_keys))) {
    res = await call('POST', '/api/games/guess', { token, body: { key, sessionId } });
    expect(res.status).toBe(200);
  }
  return res;
}

const tokenUid = new Map<string, string>();
function uidOf(token: string) {
  return tokenUid.get(token)!;
}
async function newUser(uid: string, username: string) {
  const token = await createProfile(uid, username);
  tokenUid.set(token, uid);
  return token;
}

describe('profile & usernames', () => {
  it('requires a profile, then creates one; usernames are unique case-insensitively', async () => {
    const token = await idToken('u-profile');
    expect((await call('GET', '/api/me', { token })).body).toEqual({ error: 'PROFILE_REQUIRED' });
    expect((await call('POST', '/api/games/start', { token })).status).toBe(403);

    const created = await call('POST', '/api/profile', { token, body: { username: 'MovieBuff', firstName: ' Ada ', lastName: '' } });
    expect(created.status).toBe(201);
    const me = await call('GET', '/api/me', { token });
    expect(me.body).toEqual({ uid: 'u-profile', username: 'MovieBuff', firstName: 'Ada', lastName: null, role: 'user' });

    const other = await idToken('u-other');
    const dup = await call('POST', '/api/profile', { token: other, body: { username: 'moviebuff' } });
    expect(dup).toMatchObject({ status: 409, body: { error: 'USERNAME_TAKEN' } });

    const again = await call('POST', '/api/profile', { token, body: { username: 'Another' } });
    expect(again).toMatchObject({ status: 409, body: { error: 'PROFILE_EXISTS' } });
  });

  it('checks username availability', async () => {
    await newUser('u-check', 'Taken_Name');
    const q = (u: string) => call('GET', `/api/users/check-username?username=${encodeURIComponent(u)}`).then((r) => r.body);
    expect(await q('taken_name')).toEqual({ available: false, reason: 'TAKEN' });
    expect(await q('free_name')).toEqual({ available: true });
    expect(await q('ADMIN')).toEqual({ available: false, reason: 'RESERVED' });
    expect(await q('ab')).toEqual({ available: false, reason: 'INVALID_FORMAT' });
    expect(await q('has space')).toEqual({ available: false, reason: 'INVALID_FORMAT' });
    expect(await q('a'.repeat(21))).toEqual({ available: false, reason: 'INVALID_FORMAT' });
  });
});

describe('logged-in gameplay', () => {
  it('start counts the game, tracks recent movies and stores the session in D1', async () => {
    const token = await newUser('u-start', 'starter');
    const res = await call('POST', '/api/games/start', { token });
    expect(res.status).toBe(200);
    expect(res.body.stateToken).toBeUndefined();
    expect(typeof res.body.sessionId).toBe('string');
    expect(res.body.answer).toBeUndefined();

    const session = await userSession('u-start');
    expect(session).toMatchObject({ session_id: res.body.sessionId, round: 1, lives: 6, status: 'active' });
    expect(await userStats('u-start')).toMatchObject({ games_played: 1, current_streak: 0 });
    const user = await env.DB.prepare('SELECT recent_movie_ids FROM users WHERE uid = ?').bind('u-start').first<any>();
    expect(JSON.parse(user.recent_movie_ids)).toEqual([session.movie_id]);
  });

  it('win updates statistics; next round avoids repeats; loss resets the streak', async () => {
    const token = await newUser('u-win', 'winner');
    const start = await call('POST', '/api/games/start', { token });
    const sessionId = start.body.sessionId;

    const won = await playToWin(token, sessionId);
    expect(won.body).toMatchObject({ status: 'round_won', roundsWon: 1 });
    expect(won.body.answer).toBeTruthy();
    expect(await userStats('u-win')).toMatchObject({
      rounds_won: 1,
      current_streak: 1,
      best_streak: 1,
      highest_round: 1,
      highscore: won.body.score,
    });

    // Guessing after the round is over is rejected.
    expect((await call('POST', '/api/games/guess', { token, body: { key: 'q', sessionId } })).status).toBe(409);

    const next = await call('POST', '/api/games/next', { token, body: { sessionId } });
    expect(next.body).toMatchObject({ round: 2, lives: 6, score: won.body.score, status: 'active' });
    const s2 = await userSession('u-win');
    expect(JSON.parse(s2.used_movie_ids)).toHaveLength(2);
    expect(s2.title).not.toBe(won.body.answer);
    const recent = await env.DB.prepare('SELECT recent_movie_ids FROM users WHERE uid = ?').bind('u-win').first<any>();
    expect(JSON.parse(recent.recent_movie_ids)).toHaveLength(2);

    let res: any;
    for (const key of wrongKeysFor(s2.title, 6)) res = await call('POST', '/api/games/guess', { token, body: { key, sessionId } });
    expect(res.body).toMatchObject({ status: 'lost', answer: s2.title });
    expect(await userStats('u-win')).toMatchObject({ current_streak: 0, best_streak: 1, rounds_won: 1, games_played: 1 });
  });

  it('timeout marks the session lost and resets the streak', async () => {
    const token = await newUser('u-timeout', 'sleepy');
    const start = await call('POST', '/api/games/start', { token });
    const sessionId = start.body.sessionId;
    expect((await call('POST', '/api/games/timeout', { token, body: { sessionId } })).body.error).toBe('TOO_EARLY');

    await env.DB.prepare('UPDATE statistics SET current_streak = 3 WHERE uid = ?').bind('u-timeout').run();
    await env.DB.prepare('UPDATE game_sessions SET round_started_at = ? WHERE uid = ?').bind(Date.now() - 60_500, 'u-timeout').run();
    const res = await call('POST', '/api/games/timeout', { token, body: { sessionId } });
    expect(res.body).toMatchObject({ status: 'lost', outcome: 'timeout' });
    expect(res.body.answer).toBeTruthy();
    expect((await userSession('u-timeout')).status).toBe('lost');
    expect((await userStats('u-timeout')).current_streak).toBe(0);

    // Idempotent.
    expect((await call('POST', '/api/games/timeout', { token, body: { sessionId } })).body.status).toBe('lost');
  });

  it('rejects requests for a superseded session (another tab started a new run)', async () => {
    const token = await newUser('u-tabs', 'twotabs');
    const first = await call('POST', '/api/games/start', { token });
    await call('POST', '/api/games/start', { token });
    const res = await call('POST', '/api/games/guess', { token, body: { key: 'a', sessionId: first.body.sessionId } });
    expect(res).toMatchObject({ status: 409, body: { error: 'SESSION_MISMATCH' } });
  });

  it('a stale concurrent write cannot double-count statistics (changes() guard)', async () => {
    const token = await newUser('u-race', 'racer');
    await call('POST', '/api/games/start', { token });
    const row = await userSession('u-race');
    const prev = {
      sessionId: row.session_id, movieId: row.movie_id, title: row.title, round: 1, score: 0, lives: 6,
      revealedKey: row.revealed_key, guessedKeys: JSON.parse(row.guessed_keys), usedMovieIds: JSON.parse(row.used_movie_ids),
      roundStartedAt: row.round_started_at, status: 'active' as const,
    };
    const next = { ...prev, guessedKeys: [...prev.guessedKeys, 'q'], status: 'round_won' as const, score: 25 };
    const statsStmt = () =>
      env.DB.prepare('UPDATE statistics SET rounds_won = rounds_won + 1 WHERE uid = ? AND changes() = 1').bind('u-race');

    const first = await env.DB.batch([guardedUpdateStmt(env.DB, 'u-race', prev, next), statsStmt()]);
    expect(first[0].meta.changes).toBe(1);
    // Same stale `prev` again (the losing side of a race).
    const second = await env.DB.batch([guardedUpdateStmt(env.DB, 'u-race', prev, next), statsStmt()]);
    expect(second[0].meta.changes).toBe(0);
    expect(second[1].meta.changes).toBe(0);
    expect((await userStats('u-race')).rounds_won).toBe(1);
  });

  it('/api/me/stats is keyed by the token uid and includes rank', async () => {
    const a = await newUser('u-rank-a', 'ranka');
    await newUser('u-rank-b', 'rankb');
    await env.DB.prepare('UPDATE statistics SET highscore = 500 WHERE uid = ?').bind('u-rank-b').run();
    await env.DB.prepare('UPDATE statistics SET highscore = 100, best_streak = 4 WHERE uid = ?').bind('u-rank-a').run();
    const res = await call('GET', '/api/me/stats?username=rankb', { token: a });
    expect(res.status).toBe(200);
    expect(res.body.statistics).toMatchObject({ username: 'ranka', highscore: 100, bestStreak: 4 });
    expect(res.body.rank).toBe(2);
  });
});

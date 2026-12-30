import { env } from 'cloudflare:test';
import { RANK_CAP, formatRank } from '@hangman/shared';
import { beforeAll, describe, expect, it } from 'vitest';
import { call, createProfile, idToken, inPlayer, liveRun, missingKeys, rewindRound, setupAuth, userSession, userStats, wrongKeysFor } from './helpers';

beforeAll(setupAuth);

async function playToWin(token: string, sessionId: string) {
  const s = await liveRun(uidOf(token));
  let res: any;
  for (const key of missingKeys(s.title, s.guessedKeys)) {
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
  it('start counts the game and returns the lifetime totals; D1 mirrors finished rounds only', async () => {
    const token = await newUser('u-start', 'starter');
    const res = await call('POST', '/api/games/start', { token });
    expect(res.status).toBe(200);
    expect(res.body.stateToken).toBeUndefined();
    expect(typeof res.body.sessionId).toBe('string');
    expect(res.body.answer).toBeUndefined();

    expect(res.body.lifetime).toEqual({ roundsWon: 0, highscore: 0 });

    const run = await liveRun('u-start');
    expect(run).toMatchObject({ sessionId: res.body.sessionId, round: 1, lives: 6, status: 'active' });
    // A run's start writes no mirror row (one D1 row per round, when it ends).
    expect(await userSession('u-start')).toBeNull();
    expect(await userStats('u-start')).toMatchObject({ games_played: 1, current_streak: 0 });
    // The rolling movie history lives in the player's Durable Object.
    expect(await inPlayer('u-start', async (g) => g.recent)).toEqual([run.movieId]);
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
      highscore: won.body.score,
    });

    // Guessing after the round is over is rejected.
    expect((await call('POST', '/api/games/guess', { token, body: { key: 'q', sessionId } })).status).toBe(409);

    const next = await call('POST', '/api/games/next', { token, body: { sessionId } });
    expect(next.body).toMatchObject({ round: 2, lives: 6, score: won.body.score, status: 'active' });
    // The mirror holds the round just won; the new round lives in the object.
    expect(await userSession('u-win')).toMatchObject({ session_id: sessionId, round: 1, status: 'round_won' });
    const s2 = await liveRun('u-win');
    expect(s2.usedMovieIds).toHaveLength(2);
    expect(s2.title).not.toBe(won.body.answer);
    expect(await inPlayer('u-win', async (g) => g.recent)).toHaveLength(2);

    let res: any;
    for (const key of wrongKeysFor(s2.title, 6)) res = await call('POST', '/api/games/guess', { token, body: { key, sessionId } });
    expect(res.body).toMatchObject({ status: 'lost', answer: s2.title });
    expect(await userStats('u-win')).toMatchObject({ current_streak: 0, best_streak: 1, rounds_won: 1, games_played: 1 });
    expect(await userSession('u-win')).toMatchObject({ round: 2, status: 'lost', title: s2.title });

    // The next start reports the totals as that run begins.
    const again = await call('POST', '/api/games/start', { token });
    expect(again.body.lifetime).toEqual({ roundsWon: 1, highscore: won.body.score });
  });

  it('timeout marks the session lost and resets the streak', async () => {
    const token = await newUser('u-timeout', 'sleepy');
    const start = await call('POST', '/api/games/start', { token });
    const sessionId = start.body.sessionId;
    expect((await call('POST', '/api/games/timeout', { token, body: { sessionId } })).body.error).toBe('TOO_EARLY');

    await env.DB.prepare('UPDATE statistics SET current_streak = 3 WHERE uid = ?').bind('u-timeout').run();
    await rewindRound('u-timeout', 60_500);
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

  it('counts at most RANK_CAP players ahead: below the cap the rank is RANK_CAP + 1', async () => {
    const token = await newUser('u-rank-low', 'ranklow');
    await env.DB.prepare('UPDATE statistics SET highscore = 1 WHERE uid = ?').bind('u-rank-low').run();
    const ahead = (n: number) => `WITH RECURSIVE i(n) AS (SELECT 1 UNION ALL SELECT n + 1 FROM i WHERE n < ${n})`;
    await env.DB.batch([
      env.DB.prepare(`${ahead(RANK_CAP + 20)} INSERT INTO users (uid, username, created_at) SELECT 'u-cap-' || n, 'cap_' || n, 0 FROM i`),
      env.DB.prepare(`${ahead(RANK_CAP + 20)} INSERT INTO statistics (uid, highscore, updated_at) SELECT 'u-cap-' || n, 1000 + n, 0 FROM i`),
    ]);
    try {
      const res = await call('GET', '/api/me/stats', { token });
      expect(res.body.rank).toBe(RANK_CAP + 1);
      expect(formatRank(res.body.rank)).toBe(`${RANK_CAP}+`);
    } finally {
      await env.DB.prepare("DELETE FROM users WHERE uid LIKE 'u-cap-%'").run();
    }
  });
});

import { env } from 'cloudflare:test';
import { beforeAll, describe, expect, it } from 'vitest';
import { pickRandomMovie } from '../src/game-logic';
import { call, createProfile, idToken, setupAuth } from './helpers';

beforeAll(setupAuth);

async function makeAdmin(uid: string, username: string) {
  const token = await createProfile(uid, username);
  await env.DB.prepare("UPDATE users SET role = 'admin' WHERE uid = ?").bind(uid).run();
  return token;
}

describe('authentication', () => {
  it('rejects missing, malformed, expired and foreign tokens', async () => {
    expect(await call('GET', '/api/me/stats')).toMatchObject({ status: 401, body: { error: 'UNAUTHORIZED' } });
    expect((await call('GET', '/api/me/stats', { token: 'not-a-jwt' })).status).toBe(401);
    expect((await call('GET', '/api/me', { token: await idToken('x', { expiresIn: Math.floor(Date.now() / 1000) - 10 }) })).status).toBe(401);
    expect((await call('GET', '/api/me', { token: await idToken('x', { audience: 'other-project' }) })).status).toBe(401);
    expect((await call('GET', '/api/me', { token: await idToken('x', { issuer: 'https://evil.example' }) })).status).toBe(401);
  });

  it('optionalAuth: guests pass, malformed headers are rejected', async () => {
    expect((await call('POST', '/api/games/start')).status).toBe(200);
    const bad = await call('POST', '/api/games/start', { headers: { Authorization: 'Basic abc' } });
    expect(bad).toMatchObject({ status: 401, body: { error: 'INVALID_TOKEN' } });
  });
});

describe('admin', () => {
  it('non-admins get 403 on admin routes', async () => {
    const token = await createProfile('u-plain', 'plainuser');
    expect((await call('POST', '/api/admin/reset-stats', { token })).status).toBe(403);
    expect((await call('DELETE', '/api/admin/users/someone', { token })).status).toBe(403);
    expect((await call('POST', '/api/admin/reset-stats')).status).toBe(401);
  });

  it('resets statistics', async () => {
    const admin = await makeAdmin('u-admin1', 'boss_one');
    await env.DB.prepare(
      'UPDATE statistics SET highscore = 99, games_played = 3, best_streak = 2, duels_played = 4, duels_won = 1',
    ).run();
    const res = await call('POST', '/api/admin/reset-stats', { token: admin });
    expect(res.status).toBe(200);
    const row = await env.DB.prepare(
      'SELECT MAX(highscore) AS h, MAX(games_played) AS g, MAX(best_streak) AS b, MAX(duels_played) AS dp, MAX(duels_won) AS dw FROM statistics',
    ).first<any>();
    expect(row).toEqual({ h: 0, g: 0, b: 0, dp: 0, dw: 0 });
  });

  it('backfills counter achievements for existing players, idempotently', async () => {
    const admin = await makeAdmin('u-admin4', 'boss_four');
    await createProfile('u-old', 'oldtimer');
    await env.DB.prepare('UPDATE statistics SET games_played = 12, rounds_won = 30, best_streak = 5, highscore = 120 WHERE uid = ?').bind('u-old').run();
    const first = await call('POST', '/api/admin/backfill-achievements', { token: admin });
    expect(first.status).toBe(200);
    expect(first.body.next).toBeNull();
    expect(first.body.awarded).toBeGreaterThan(0);
    const held = await env.DB.prepare('SELECT achievement_id AS id FROM user_achievements WHERE uid = ?').bind('u-old').all<any>();
    expect(held.results.map((r: any) => r.id)).toEqual(
      expect.arrayContaining(['rounds_25', 'games_10', 'streak_5', 'score_100']),
    );
    expect(held.results.map((r: any) => r.id)).not.toContain('gap_7');
    const row = await env.DB.prepare('SELECT achievement_count AS n FROM statistics WHERE uid = ?').bind('u-old').first<any>();
    expect(row.n).toBe(held.results.length);
    expect((await call('POST', '/api/admin/backfill-achievements', { token: admin })).body.awarded).toBe(0);
    const plain = await createProfile('u-plain2', 'plain_two');
    expect((await call('POST', '/api/admin/backfill-achievements', { token: plain })).status).toBe(403);
  });

  it('reset also clears achievements', async () => {
    const admin = await makeAdmin('u-admin3', 'boss_three');
    const player = await createProfile('u-ach-reset', 'resetme');
    await call('POST', '/api/games/start', { token: player });
    const before = await env.DB.prepare('SELECT COUNT(*) AS n FROM user_achievements').first<any>();
    expect(before.n).toBeGreaterThan(0);
    await call('POST', '/api/admin/reset-stats', { token: admin });
    expect(await env.DB.prepare('SELECT COUNT(*) AS n FROM user_achievements').first<any>()).toEqual({ n: 0 });
    expect(await env.DB.prepare("SELECT COUNT(*) AS n FROM statistics WHERE achievement_count > 0 OR achievements != '0'").first<any>()).toEqual({ n: 0 });
  });

  it('deletes users case-insensitively and cascades to all related rows', async () => {
    const admin = await makeAdmin('u-admin2', 'boss_two');
    const victim = await createProfile('u-victim', 'Victim');
    await call('POST', '/api/games/start', { token: victim });

    expect((await call('DELETE', '/api/admin/users/nobody_here', { token: admin })).status).toBe(404);
    expect((await call('DELETE', '/api/admin/users/BOSS_TWO', { token: admin })).body.error).toBe('CANNOT_DELETE_SELF');
    const res = await call('DELETE', '/api/admin/users/VICTIM', { token: admin });
    expect(res.status).toBe(200);
    for (const table of ['users', 'statistics', 'game_sessions', 'user_achievements']) {
      const row = await env.DB.prepare(`SELECT COUNT(*) AS n FROM ${table} WHERE uid = ?`).bind('u-victim').first<any>();
      expect(row.n, table).toBe(0);
    }
  });
});

describe('DELETE /api/me', () => {
  it('lets a user erase their own data, cascading to all related rows', async () => {
    const token = await createProfile('u-self', 'SelfDel');
    await call('POST', '/api/games/start', { token });
    expect((await call('DELETE', '/api/me')).status).toBe(401);
    const res = await call('DELETE', '/api/me', { token });
    expect(res.status).toBe(200);
    expect(res.body.deleted).toBe(true);
    for (const table of ['users', 'statistics', 'game_sessions', 'user_achievements']) {
      const row = await env.DB.prepare(`SELECT COUNT(*) AS n FROM ${table} WHERE uid = ?`).bind('u-self').first<any>();
      expect(row.n, table).toBe(0);
    }
    // Idempotent: a user with no profile can still finish deleting their sign-in identity.
    expect((await call('DELETE', '/api/me', { token })).body.deleted).toBe(false);
  });
});

describe('leaderboard', () => {
  it('is public, ordered, shows usernames only, and is cacheable', async () => {
    await createProfile('u-lb1', 'alpha');
    await createProfile('u-lb2', 'bravo');
    await createProfile('u-lb3', 'charlie');
    await env.DB.prepare('UPDATE statistics SET highscore = 50, best_streak = 2 WHERE uid = ?').bind('u-lb1').run();
    await env.DB.prepare('UPDATE statistics SET highscore = 50, best_streak = 5 WHERE uid = ?').bind('u-lb2').run();
    const res = await call('GET', '/api/leaderboard');
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toContain('max-age=30');
    expect(res.body.map((r: any) => r.username)).toEqual(['bravo', 'alpha']); // charlie has 0 => hidden
    expect(Object.keys(res.body[0]).sort()).toEqual(
      ['achievements', 'bestStreak', 'gamesPlayed', 'highscore', 'roundsWon', 'username'].sort(),
    );
    expect(JSON.stringify(res.body)).not.toContain('@');
  });

  it('never grants CORS: only the same-origin site can read the API', async () => {
    const res = await call('GET', '/api/leaderboard', { headers: { Origin: 'https://evil.example' } });
    expect(res.headers.get('access-control-allow-origin')).toBeNull();
  });
});

describe('movie selection', () => {
  it('honours exclusions without ORDER BY RANDOM()', async () => {
    const { results } = await env.DB.prepare('SELECT id FROM movies').all<{ id: number }>();
    const all = results.map((r) => r.id);
    const keep = all[3];
    for (let i = 0; i < 10; i++) {
      const m = await pickRandomMovie(env.DB, all.filter((id) => id !== keep), null);
      expect(m.id).toBe(keep);
    }
  });
});

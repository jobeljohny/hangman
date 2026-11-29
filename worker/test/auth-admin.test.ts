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
    await env.DB.prepare('UPDATE statistics SET highscore = 99, games_played = 3, best_streak = 2').run();
    const res = await call('POST', '/api/admin/reset-stats', { token: admin });
    expect(res.status).toBe(200);
    const row = await env.DB.prepare('SELECT MAX(highscore) AS h, MAX(games_played) AS g, MAX(best_streak) AS b FROM statistics').first<any>();
    expect(row).toEqual({ h: 0, g: 0, b: 0 });
  });

  it('deletes users case-insensitively and cascades to all related rows', async () => {
    const admin = await makeAdmin('u-admin2', 'boss_two');
    const victim = await createProfile('u-victim', 'Victim');
    await call('POST', '/api/games/start', { token: victim });

    expect((await call('DELETE', '/api/admin/users/nobody_here', { token: admin })).status).toBe(404);
    expect((await call('DELETE', '/api/admin/users/BOSS_TWO', { token: admin })).body.error).toBe('CANNOT_DELETE_SELF');
    const res = await call('DELETE', '/api/admin/users/VICTIM', { token: admin });
    expect(res.status).toBe(200);
    for (const table of ['users', 'statistics', 'game_sessions']) {
      const row = await env.DB.prepare(`SELECT COUNT(*) AS n FROM ${table} WHERE uid = ?`).bind('u-victim').first<any>();
      expect(row.n, table).toBe(0);
    }
  });
});

describe('leaderboard', () => {
  it('is public, ordered, shows usernames only, and is cacheable', async () => {
    await createProfile('u-lb1', 'alpha');
    await createProfile('u-lb2', 'bravo');
    await createProfile('u-lb3', 'charlie');
    await env.DB.prepare('UPDATE statistics SET highscore = 50, highest_round = 2 WHERE uid = ?').bind('u-lb1').run();
    await env.DB.prepare('UPDATE statistics SET highscore = 50, highest_round = 5 WHERE uid = ?').bind('u-lb2').run();
    const res = await call('GET', '/api/leaderboard', { headers: { Origin: 'https://hangman.example' } });
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toContain('max-age=30');
    expect(res.headers.get('access-control-allow-origin')).toBe('https://hangman.example');
    expect(res.body.map((r: any) => r.username)).toEqual(['bravo', 'alpha']); // charlie has 0 => hidden
    expect(Object.keys(res.body[0]).sort()).toEqual(
      ['bestStreak', 'gamesPlayed', 'highestRound', 'highscore', 'roundsWon', 'username'].sort(),
    );
    expect(JSON.stringify(res.body)).not.toContain('@');
  });

  it('does not grant CORS to unknown origins', async () => {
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
      const m = await pickRandomMovie(env.DB, all.filter((id) => id !== keep));
      expect(m.id).toBe(keep);
    }
  });
});

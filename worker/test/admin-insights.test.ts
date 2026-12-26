import { env } from 'cloudflare:test';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { call, createProfile, setupAuth } from './helpers';

beforeAll(setupAuth);
// Storage is shared across tests in a file; start each from no users (cascades to their rows).
beforeEach(async () => {
  await env.DB.prepare('DELETE FROM users').run();
});

const DAY = 86_400_000;

async function makeAdmin(uid: string, username: string) {
  const token = await createProfile(uid, username);
  await env.DB.prepare("UPDATE users SET role = 'admin' WHERE uid = ?").bind(uid).run();
  return token;
}

describe('admin insights', () => {
  it('are admin-only', async () => {
    const token = await createProfile('u-ins-plain', 'ins_plain');
    expect((await call('GET', '/api/admin/overview', { token })).status).toBe(403);
    expect((await call('GET', '/api/admin/users', { token })).status).toBe(403);
    expect((await call('GET', '/api/admin/overview')).status).toBe(401);
  });

  it('overview: totals, recency, funnel and recent players', async () => {
    const admin = await makeAdmin('u-ins-admin', 'ins_admin');
    const player = await createProfile('u-ins-p1', 'ins_player');
    await call('POST', '/api/games/start', { token: player });
    // A stale player: played 10 days ago, joined 40 days ago.
    await createProfile('u-ins-old', 'ins_old');
    await env.DB.prepare('UPDATE statistics SET games_played = 12, rounds_won = 20, best_streak = 4, highscore = 90, updated_at = ? WHERE uid = ?')
      .bind(Date.now() - 10 * DAY, 'u-ins-old')
      .run();
    await env.DB.prepare('UPDATE users SET created_at = ? WHERE uid = ?').bind(Date.now() - 40 * DAY, 'u-ins-old').run();

    const res = await call('GET', '/api/admin/overview?tz=-330', { token: admin });
    expect(res.status).toBe(200);
    const o = res.body;
    expect(o.tzOffsetMinutes).toBe(-330);
    expect(o.totals.users).toBe(3);
    expect(o.totals.new30d).toBe(2);
    expect(o.totals.played).toBe(2);
    expect(o.totals.played10).toBe(1);
    expect(o.totals.online).toBe(1);
    expect(o.totals.active24h).toBe(1);
    expect(o.totals.active30d).toBe(2);
    expect(o.totals.topHighscore).toBe(90);

    // Most recent first; the admin never played so is not listed.
    expect(o.recentPlayers.map((p: any) => p.username)).toEqual(['ins_player', 'ins_old']);
    // The mirror holds finished rounds only: a run whose first round is still going has none yet.
    expect(o.recentPlayers[0].run).toBeNull();
    expect(o.recentPlayers[1].run).toBeNull();
    expect(o.topByGames[0].username).toBe('ins_old');
    expect(o.signupsByDay.reduce((n: number, d: any) => n + d.count, 0)).toBe(2);
    // Day keys must be whole local-day numbers or the chart can't match them (D1 binds numbers as REAL).
    const today = Math.floor((o.generatedAt + 330 * 60_000) / DAY);
    expect(o.signupsByDay.at(-1)).toEqual({ day: today, count: 2 });
    expect(o.unlocksByDay.at(-1).day).toBe(today);
    expect(o.catalogue.active).toBeGreaterThan(0);
    expect(o.catalogue.missingYear).toBe(1);
    // The first game start unlocks at least one achievement.
    expect(o.achievementCounts.length).toBeGreaterThan(0);
    expect(o.recentUnlocks[0].username).toBe('ins_player');
  });

  it('a stats reset does not make never-played accounts look active', async () => {
    const admin = await makeAdmin('u-ins-admin2', 'ins_admin2');
    await createProfile('u-ins-idle', 'ins_idle');
    await call('POST', '/api/admin/reset-stats', { token: admin });
    const o = (await call('GET', '/api/admin/overview', { token: admin })).body;
    expect(o.totals.active24h).toBe(0);
    expect(o.recentPlayers).toEqual([]);
  });

  it('users: searches, sorts and pages', async () => {
    const admin = await makeAdmin('u-ins-admin3', 'ins_admin3');
    await createProfile('u-ins-a', 'zz_alpha');
    await createProfile('u-ins-b', 'zz_bravo');
    await createProfile('u-ins-c', 'under_score');
    await env.DB.prepare('UPDATE statistics SET highscore = 70 WHERE uid = ?').bind('u-ins-b').run();

    const search = await call('GET', '/api/admin/users?q=zz&sort=highscore', { token: admin });
    expect(search.status).toBe(200);
    expect(search.body.players.map((p: any) => p.username)).toEqual(['zz_bravo', 'zz_alpha']);
    expect(search.body.hasMore).toBe(false);

    // LIKE wildcards are escaped: "_" only matches a literal underscore.
    const literal = await call('GET', '/api/admin/users?q=r_s', { token: admin });
    expect(literal.body.players.map((p: any) => p.username)).toEqual(['under_score']);

    // Unknown sorts fall back to "recent" instead of erroring.
    expect((await call('GET', '/api/admin/users?sort=toString', { token: admin })).status).toBe(200);
  });
});

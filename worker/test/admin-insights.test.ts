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
    // From the summary row the importer refreshes (migration 0010), not a scan of the catalogue.
    expect(o.catalogue).toMatchObject({ total: 8, active: 8, missingYear: 1, missingGenres: 1 });
    expect(o.catalogue.countedAt).toEqual(expect.any(Number));
    // Achievements only as totals, from the statistics rows (the first game start unlocks one).
    expect(o.totals.achievementUnlocks).toBeGreaterThan(0);
    expect(o.totals.playersWithAchievements).toBe(1);
    expect(o).not.toHaveProperty('recentUnlocks');
  });

  it('a stats reset does not make never-played accounts look active', async () => {
    const admin = await makeAdmin('u-ins-admin2', 'ins_admin2');
    await createProfile('u-ins-idle', 'ins_idle');
    await call('POST', '/api/admin/reset-stats', { token: admin });
    const o = (await call('GET', '/api/admin/overview', { token: admin })).body;
    expect(o.totals.active24h).toBe(0);
    expect(o.recentPlayers).toEqual([]);
  });

  it('overview: duel log totals, chart, latest duels and top duellers', async () => {
    await env.DB.prepare('DELETE FROM duels').run();
    const admin = await makeAdmin('u-ins-admin4', 'ins_admin4');
    await createProfile('u-ins-d1', 'duel_one');
    await createProfile('u-ins-d2', 'duel_two');
    await createProfile('u-ins-d3', 'duel_three');
    await env.DB.prepare('UPDATE statistics SET duels_played = 3, duels_won = 2 WHERE uid = ?').bind('u-ins-d1').run();
    await env.DB.prepare('UPDATE statistics SET duels_played = 4, duels_won = 0 WHERE uid = ?').bind('u-ins-d2').run();
    await env.DB.prepare('UPDATE statistics SET duels_played = 1, duels_won = 0 WHERE uid = ?').bind('u-ins-d3').run();

    const now = Date.now();
    const p = (uid: string, score: number, rank: number, left = false) => ({ uid, score, rank, left });
    const duels: [number, string | null, object[]][] = [
      [now - 40 * DAY, 'u-ins-d1', [p('u-ins-d1', 50, 1), p('u-ins-d2', 10, 2)]], // before the chart
      [now - 3 * DAY, 'u-ins-d1', [p('u-ins-d1', 40, 1), p('u-ins-d2', 30, 2), p('u-ins-gone', 0, 3, true)]],
      [now - 60_000, null, [p('u-ins-d2', 20, 1), p('u-ins-d3', 20, 1)]], // shared first place
    ];
    for (const [at, winner, players] of duels) {
      await env.DB.prepare('INSERT INTO duels (id, ended_at, rounds, players, winner) VALUES (?, ?, 3, ?, ?)')
        .bind(at * 1024 + 7, at, JSON.stringify(players), winner)
        .run();
    }

    const o = (await call('GET', '/api/admin/overview?tz=0', { token: admin })).body;
    expect(o.totals.duellers).toBe(3);
    // Counts cover the chart's 30 days; `since` is still the oldest logged duel.
    expect(o.duels).toEqual({ last30d: 2, last24h: 1, last7d: 2, avgPlayers: 2.5, sharedFirst: 1, since: now - 40 * DAY });
    expect(o.duelsByDay.reduce((n: number, d: any) => n + d.count, 0)).toBe(2);
    expect(o.duelsByDay.at(-1)).toEqual({ day: Math.floor((now - 60_000) / DAY), count: 1 });

    expect(o.recentDuels).toHaveLength(3);
    expect(o.recentDuels[0]).toEqual({
      endedAt: now - 60_000,
      rounds: 3,
      shared: true,
      players: [
        { username: 'duel_two', score: 20, rank: 1, left: false, winner: false },
        { username: 'duel_three', score: 20, rank: 1, left: false, winner: false },
      ],
    });
    // Players in standings order; an account deleted since shows without a username.
    expect(o.recentDuels[1].players).toEqual([
      { username: 'duel_one', score: 40, rank: 1, left: false, winner: true },
      { username: 'duel_two', score: 30, rank: 2, left: false, winner: false },
      { username: null, score: 0, rank: 3, left: true, winner: false },
    ]);

    expect(o.topDuellers.map((x: any) => [x.username, x.duelsPlayed, x.duelsWon])).toEqual([
      ['duel_two', 4, 0],
      ['duel_one', 3, 2],
      ['duel_three', 1, 0],
    ]);
    const sorted = await call('GET', '/api/admin/users?sort=duels', { token: admin });
    expect(sorted.body.players[0].username).toBe('duel_two');

    // A stats reset clears the log with the counters.
    await call('POST', '/api/admin/reset-stats', { token: admin });
    const after = (await call('GET', '/api/admin/overview', { token: admin })).body;
    expect(after.duels.last30d).toBe(0);
    expect(after.duels.since).toBeNull();
    expect(after.recentDuels).toEqual([]);
    expect(after.topDuellers).toEqual([]);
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

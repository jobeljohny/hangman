import { env } from 'cloudflare:test';
import { beforeAll, describe, expect, it } from 'vitest';
import { afterWin, wonStatsStmts } from '../src/d1-mirror';
import type { StatsRow } from '../src/achievements';
import { createProfile, setupAuth, userStats } from './helpers';

beforeAll(setupAuth);

/** Rows D1 bills as written for a batch (the free plan allows 100k per day). */
const rowsWritten = (results: D1Result[]) => results.reduce((n, r) => n + (r.meta.rows_written ?? 0), 0);

describe('won-round statistics writes', () => {
  it('a usual win costs one row: the leaderboard index is only touched by a record', async () => {
    await createProfile('u-sw-usual', 'swusual');
    await env.DB.prepare('UPDATE statistics SET highscore = 1000, best_streak = 10, current_streak = 2 WHERE uid = ?')
      .bind('u-sw-usual')
      .run();

    const results = await env.DB.batch(wonStatsStmts(env.DB, 'u-sw-usual', 40, Date.now(), false));
    expect(rowsWritten(results)).toBe(1);
    expect(await userStats('u-sw-usual')).toMatchObject({ rounds_won: 1, current_streak: 3, best_streak: 10, highscore: 1000 });
    // What the achievements see: the row after the round.
    expect(afterWin(results[0]!.results[0] as StatsRow, 40)).toMatchObject({ current_streak: 3, best_streak: 10, highscore: 1000 });
  });

  it('a record win updates the records (and only then pays for the index)', async () => {
    await createProfile('u-sw-record', 'swrecord');
    await env.DB.prepare('UPDATE statistics SET highscore = 30, best_streak = 2, current_streak = 2 WHERE uid = ?')
      .bind('u-sw-record')
      .run();

    const results = await env.DB.batch(wonStatsStmts(env.DB, 'u-sw-record', 50, Date.now(), false));
    expect(rowsWritten(results)).toBe(3);
    expect(await userStats('u-sw-record')).toMatchObject({ rounds_won: 1, current_streak: 3, best_streak: 3, highscore: 50 });
    expect(afterWin(results[0]!.results[0] as StatsRow, 50)).toMatchObject({ current_streak: 3, best_streak: 3, highscore: 50 });

    // A streak record alone (score below the best) also counts.
    await env.DB.batch(wonStatsStmts(env.DB, 'u-sw-record', 10, Date.now(), false));
    expect(await userStats('u-sw-record')).toMatchObject({ current_streak: 4, best_streak: 4, highscore: 50 });
  });

  it('guarded on the mirror: a replayed round changes nothing', async () => {
    await createProfile('u-sw-guard', 'swguard');
    const noop = env.DB.prepare('UPDATE statistics SET updated_at = updated_at WHERE uid = ?').bind('nobody');
    const results = await env.DB.batch([noop, ...wonStatsStmts(env.DB, 'u-sw-guard', 50, Date.now())]);
    expect(rowsWritten(results)).toBe(0);
    expect(await userStats('u-sw-guard')).toMatchObject({ rounds_won: 0, highscore: 0, best_streak: 0 });
  });
});

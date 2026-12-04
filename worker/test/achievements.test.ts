import { env } from 'cloudflare:test';
import { beforeAll, describe, expect, it } from 'vitest';
import { CATALOG, CATALOG_SIZE, evaluateAchievements, type AwardEvent, type StatsRow } from '../src/achievements';
import type { GameState } from '../src/types';
import { call, createProfile, missingKeys, setupAuth, userSession, userStats, wrongKeysFor } from './helpers';

beforeAll(setupAuth);

const NOW = 1_800_000_000_000;

const stats = (over: Partial<StatsRow> = {}): StatsRow => ({
  games_played: 1,
  rounds_won: 0,
  current_streak: 0,
  best_streak: 0,
  highscore: 0,
  achievements: '0',
  achievement_count: 0,
  ...over,
});

const state = (over: Partial<GameState> = {}): GameState => ({
  sessionId: 's',
  movieId: 1,
  title: 'big fish',
  round: 1,
  score: 0,
  lives: 6,
  revealedKey: 'b',
  guessedKeys: ['b'],
  usedMovieIds: [1],
  roundStartedAt: NOW - 20_000,
  status: 'active',
  ...over,
});

const ids = (row: StatsRow, ev: AwardEvent) => evaluateAchievements(row, ev)?.ids ?? [];
const won = (prev: Partial<GameState>, next: Partial<GameState>, now = NOW): AwardEvent => {
  const p = state(prev);
  return { kind: 'won', prev: p, next: state({ ...prev, status: 'round_won', ...next }), now };
};
const lost = (next: Partial<GameState>, timeout = false): AwardEvent => ({
  kind: 'lost',
  next: state({ status: 'lost', ...next }),
  timeout,
});

/**
 * Bit positions already stored in `statistics.achievements`. Frozen: new achievements may only be
 * appended after these, so extend this list when you add one, never edit it.
 */
// prettier-ignore
const FROZEN_ORDER = [
  'rounds_1', 'rounds_5', 'rounds_10', 'rounds_25', 'rounds_50', 'rounds_100', 'rounds_250', 'rounds_500',
  'rounds_1000', 'rounds_2500', 'rounds_5000', 'rounds_10000', 'rounds_25000',
  'games_1', 'games_5', 'games_10', 'games_25', 'games_50', 'games_100', 'games_250', 'games_500', 'games_1000',
  'games_2500', 'games_5000',
  'streak_2', 'streak_3', 'streak_5', 'streak_7', 'streak_10', 'streak_12', 'streak_15', 'streak_20', 'streak_25',
  'streak_30', 'streak_40', 'streak_50', 'streak_100',
  'score_50', 'score_100', 'score_250', 'score_500', 'score_1000', 'score_1500', 'score_2000', 'score_3000',
  'score_5000', 'score_7500', 'score_10000', 'score_15000',
  'age_7', 'age_30', 'age_90', 'age_180', 'age_365', 'gap_7', 'gap_30',
  'meta_25', 'meta_50', 'meta_all',
  'spotless', 'hot_hands', 'flawless_r5', 'flawless_r10', 'flawless_r20', 'smooth', 'one_guess', 'clutch',
  'clutch_r5', 'clutch_r10', 'buzzer', 'photo_finish',
  'speed_10', 'speed_5',
  'jackpot_100', 'jackpot_200', 'jackpot_400',
  'letter_z', 'letter_x', 'letter_q', 'letter_j', 'title_digit', 'title_long', 'title_tiny', 'many_guesses',
  'alphabetical', 'vowel_movement',
  'dead_arrival', 'so_close', 'zero_six', 'sleepwalker', 'overthinker', 'heartbreak', 'fall_r10', 'fall_r25',
  'out_of_time',
];

describe('catalog', () => {
  it('has 95 unique ids', () => {
    expect(CATALOG_SIZE).toBe(95);
    expect(new Set(CATALOG.map((d) => d.id)).size).toBe(95);
  });

  it('never moves an existing bit (append only)', () => {
    expect(CATALOG.slice(0, FROZEN_ORDER.length).map((d) => d.id)).toEqual(FROZEN_ORDER);
  });
});

describe('evaluateAchievements (pure)', () => {
  const START: AwardEvent = { kind: 'start', now: NOW, createdAt: NOW, lastActiveAt: NOW };

  it('awards counter achievements once and skips the ones already held', () => {
    const first = evaluateAchievements(stats({ rounds_won: 5, games_played: 5 }), START)!;
    expect(first.ids).toEqual(expect.arrayContaining(['rounds_1', 'rounds_5', 'games_1', 'games_5']));
    expect(first.count).toBe(first.ids.length);
    // Same stats, now holding them: nothing new.
    const again = evaluateAchievements(
      stats({ rounds_won: 5, games_played: 5, achievements: first.mask, achievement_count: first.count }),
      START,
    );
    expect(again).toBeNull();
  });

  it('handles best streak and highscore', () => {
    const r = ids(stats({ best_streak: 10, highscore: 1000 }), START);
    expect(r).toEqual(expect.arrayContaining(['streak_10', 'streak_7', 'score_1000', 'score_500']));
    expect(r).not.toContain('streak_12');
  });

  it('awards account age and comebacks only when a game starts', () => {
    const DAY = 86_400_000;
    const start: AwardEvent = { kind: 'start', now: NOW, createdAt: NOW - 40 * DAY, lastActiveAt: NOW - 35 * DAY };
    const r = ids(stats({ games_played: 4 }), start);
    expect(r).toEqual(expect.arrayContaining(['age_7', 'age_30', 'gap_7', 'gap_30']));
    expect(r).not.toContain('age_90');
    // A brand new player's first game is not a "comeback".
    expect(ids(stats({ games_played: 1 }), { ...start, lastActiveAt: NOW - 35 * DAY })).not.toContain('gap_7');
    // Not evaluated on guess events.
    expect(ids(stats({ games_played: 4 }), lost({}))).not.toContain('age_7');
  });

  it('awards flawless, clutch, speed and jackpot wins', () => {
    const flawlessFast = ids(
      stats(),
      won({ round: 12, score: 100, guessedKeys: ['b', 'i', 'g'] }, { score: 520, guessedKeys: ['b', 'i', 'g', 'f', 's', 'h'] }, NOW - 12_000 + 20_000),
    );
    expect(flawlessFast).toEqual(
      expect.arrayContaining(['spotless', 'flawless_r5', 'flawless_r10', 'jackpot_100', 'jackpot_200', 'jackpot_400']),
    );
    expect(flawlessFast).not.toContain('flawless_r20');

    const clutch = ids(stats(), won({ round: 6 }, { lives: 1, guessedKeys: ['b', 'i', 'g', 'f', 's', 'h'] }, NOW - 20_000 + 59_000));
    expect(clutch).toEqual(expect.arrayContaining(['clutch', 'clutch_r5', 'buzzer', 'photo_finish']));
    expect(clutch).not.toContain('spotless');
    expect(clutch).not.toContain('clutch_r10');

    const quick = ids(stats(), won({ roundStartedAt: NOW - 4_000 }, { guessedKeys: ['b', 'i'] }));
    expect(quick).toEqual(expect.arrayContaining(['speed_10', 'speed_5', 'one_guess']));
  });

  it('awards title-based wins', () => {
    const titled = (title: string, guessedKeys: string[] = ['b', 'i']) =>
      ids(stats(), won({ title }, { title, guessedKeys }));
    expect(titled('zodiac')).toContain('letter_z');
    expect(titled('the x files')).toContain('letter_x');
    expect(titled('quest')).toContain('letter_q');
    expect(titled('jaws')).toContain('letter_j');
    expect(titled('se7en')).toContain('title_digit');
    expect(titled('a'.repeat(12) + ' ' + 'b'.repeat(12))).toContain('title_long');
    expect(titled('up')).toContain('title_tiny');
    expect(titled('big fish', ['b', 'a', 'c', 'd', 'e'])).toContain('alphabetical');
    expect(titled('big fish', ['b', 'e', 'a', 'c', 'd'])).not.toContain('alphabetical');
    expect(titled('big fish', ['b', 'a', 'e', 'i', 'o', 'u', 's'])).toContain('vowel_movement');
    expect(titled('big fish', ['b', ...'cdfghjklmnpqrs'])).toContain('many_guesses');
  });

  it('awards losses', () => {
    expect(ids(stats(), lost({ round: 1 }))).toContain('dead_arrival');
    expect(ids(stats(), lost({ round: 10, score: 400 }))).toEqual(
      expect.arrayContaining(['fall_r10', 'heartbreak']),
    );
    expect(ids(stats(), lost({ round: 26 }))).toContain('fall_r25');
    // One distinct letter still missing ('big fish' -> missing only 'h').
    expect(ids(stats(), lost({ guessedKeys: ['b', 'i', 'g', 'f', 's', 'x', 'y', 'z'], lives: 0 }))).toContain('so_close');
    expect(ids(stats(), lost({ lives: 0, guessedKeys: ['b', 'x', 'y', 'z', 'q', 'w', 'v'] }))).toContain('zero_six');

    const timeoutNoGuess = ids(stats(), lost({ round: 6 }, true));
    expect(timeoutNoGuess).toEqual(expect.arrayContaining(['sleepwalker', 'overthinker', 'out_of_time']));
    expect(ids(stats(), lost({ round: 6, guessedKeys: ['b', 'i'] }, false))).not.toContain('out_of_time');
  });

  it('awards collector achievements from the running count', () => {
    // Already holding 24, and this event unlocks several more -> meta_25 joins them.
    const r = evaluateAchievements(
      stats({ games_played: 100, rounds_won: 100, achievement_count: 24, achievements: '1' }),
      START,
    )!;
    expect(r.ids).toContain('meta_25');
  });
});

describe('achievements over HTTP', () => {
  async function newUser(uid: string, username: string) {
    return createProfile(uid, username);
  }
  const unlockedRows = (uid: string) =>
    env.DB.prepare('SELECT achievement_id AS id FROM user_achievements WHERE uid = ? ORDER BY achievement_id')
      .bind(uid)
      .all<{ id: string }>()
      .then((r) => r.results.map((x) => x.id));

  it('unlocks on start and on a won round, returns them for the toast and persists them', async () => {
    const token = await newUser('u-ach1', 'achiever');
    const start = await call('POST', '/api/games/start', { token });
    expect(start.body.newAchievements).toEqual(['games_1']);
    expect(await unlockedRows('u-ach1')).toEqual(['games_1']);
    expect(await userStats('u-ach1')).toMatchObject({ achievement_count: 1 });

    // Win round 1.
    const sessionId = start.body.sessionId;
    const s = await userSession('u-ach1');
    let res: any;
    for (const key of missingKeys(s.title, JSON.parse(s.guessed_keys))) {
      res = await call('POST', '/api/games/guess', { token, body: { key, sessionId } });
    }
    expect(res.body.status).toBe('round_won');
    expect(res.body.newAchievements).toEqual(expect.arrayContaining(['rounds_1', 'spotless']));
    expect(res.body.newAchievements).not.toContain('games_1');

    const held = await unlockedRows('u-ach1');
    expect(held).toEqual(expect.arrayContaining(['games_1', 'rounds_1', 'spotless']));
    expect(await userStats('u-ach1')).toMatchObject({ achievement_count: held.length });

    // Nothing new on the next identical-state event: second start only re-awards nothing it holds.
    const again = await call('POST', '/api/games/start', { token });
    expect(again.body.newAchievements ?? []).not.toContain('games_1');
  });

  it('awards a loss achievement and never re-awards it', async () => {
    const token = await newUser('u-ach2', 'loser_two');
    const start = await call('POST', '/api/games/start', { token });
    const sessionId = start.body.sessionId;
    const s = await userSession('u-ach2');
    let res: any;
    for (const key of wrongKeysFor(s.title, 6)) res = await call('POST', '/api/games/guess', { token, body: { key, sessionId } });
    expect(res.body.status).toBe('lost');
    expect(res.body.newAchievements).toEqual(expect.arrayContaining(['dead_arrival', 'zero_six']));
    expect(await unlockedRows('u-ach2')).toEqual(expect.arrayContaining(['dead_arrival', 'zero_six']));

    const second = await call('POST', '/api/games/start', { token });
    const s2 = await userSession('u-ach2');
    let res2: any;
    for (const key of wrongKeysFor(s2.title, 6)) res2 = await call('POST', '/api/games/guess', { token, body: { key, sessionId: second.body.sessionId } });
    expect(res2.body.newAchievements ?? []).not.toContain('dead_arrival');
  });

  it('timeout unlocks "asleep at the movies"', async () => {
    const token = await newUser('u-ach3', 'napper');
    const start = await call('POST', '/api/games/start', { token });
    await env.DB.prepare('UPDATE game_sessions SET round_started_at = ? WHERE uid = ?').bind(Date.now() - 60_500, 'u-ach3').run();
    const res = await call('POST', '/api/games/timeout', { token, body: { sessionId: start.body.sessionId } });
    expect(res.body.newAchievements).toEqual(expect.arrayContaining(['sleepwalker', 'overthinker', 'dead_arrival']));
  });

  it('guests earn nothing and the response has no newAchievements', async () => {
    const res = await call('POST', '/api/games/start');
    expect(res.body.newAchievements).toBeUndefined();
  });

  it('lists my unlocks with dates and exposes the count on stats and the leaderboard', async () => {
    const token = await newUser('u-ach4', 'lister');
    await call('POST', '/api/games/start', { token });
    const mine = await call('GET', '/api/me/achievements', { token });
    expect(mine.status).toBe(200);
    expect(mine.body).toEqual([{ id: 'games_1', unlockedAt: expect.any(Number) }]);
    expect((await call('GET', '/api/me/achievements')).status).toBe(401);

    const stats = await call('GET', '/api/me/stats', { token });
    expect(stats.body.statistics.achievements).toBe(1);

    await env.DB.prepare('UPDATE statistics SET highscore = 5 WHERE uid = ?').bind('u-ach4').run();
    const board = await call('GET', '/api/leaderboard');
    expect(board.body.find((r: any) => r.username === 'lister')).toMatchObject({ achievements: 1 });
  });

  it('a stale write cannot overwrite a newer bitset (optimistic guard)', async () => {
    const token = await newUser('u-ach5', 'guarded');
    await call('POST', '/api/games/start', { token });
    const before = await userStats('u-ach5');
    // Simulate a racing request that already moved the bitset on.
    await env.DB.prepare("UPDATE statistics SET achievements = 'ff', achievement_count = 8 WHERE uid = ?").bind('u-ach5').run();
    const { persistAwardStmts } = await import('../src/achievements');
    const stmts = persistAwardStmts(env.DB, 'u-ach5', { ids: ['rounds_1'], previousMask: before.achievements, mask: '3', count: 2 }, Date.now());
    await env.DB.batch(stmts);
    expect(await userStats('u-ach5')).toMatchObject({ achievements: 'ff', achievement_count: 8 });
    expect(await unlockedRows('u-ach5')).not.toContain('rounds_1');
  });
});

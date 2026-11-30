import { timeLeftSeconds } from './game-logic';
import type { GameState } from './types';

/**
 * Achievement catalog and evaluator.
 *
 * Efficiency model (this runs on the hot path of every scoring request):
 *  - The stats UPDATE that already happens returns the row (`RETURNING`), including `achievements`,
 *    a hex bitset of what the player already holds. Evaluation is therefore pure in-memory work
 *    (one pass over the catalog, skipping held bits): no extra read, no extra round-trip.
 *  - Nothing is written unless something unlocks, and the write is deferred with `waitUntil`, so it
 *    never adds latency to the response. It is idempotent and guarded by the previous bitset, so a
 *    lost or raced write simply re-awards on the next scoring request.
 *
 * Rules for editing the catalog:
 *  - APPEND ONLY. An entry's position in CATALOG is its bit in `statistics.achievements`, and its `id`
 *    is stored in `user_achievements`. Never reorder, insert in the middle, rename or delete entries.
 *  - Keep one entry per line, matching Frontend/src/app/features/stats/achievements.data.ts
 *    (scripts/check-achievements.mjs, run by `npm test`, enforces ids, order and counter targets).
 */

const DAY_MS = 86_400_000;

export interface StatsRow {
  games_played: number;
  rounds_won: number;
  current_streak: number;
  best_streak: number;
  highscore: number;
  achievements: string;
  achievement_count: number;
}

/** Columns the scoring UPDATEs return so the evaluator needs no further read. */
export const STATS_RETURNING =
  'RETURNING games_played, rounds_won, current_streak, best_streak, highscore, achievements, achievement_count';

export type AwardEvent =
  | { kind: 'won'; prev: GameState; next: GameState; now: number }
  | { kind: 'lost'; next: GameState; timeout: boolean }
  | { kind: 'start'; now: number; createdAt: number; lastActiveAt: number };

interface WonInfo {
  round: number;
  lives: number;
  timeLeft: number;
  elapsedMs: number;
  keys: string[];
  title: string;
  gain: number;
}

interface LostInfo {
  round: number;
  lives: number;
  keys: string[];
  score: number;
  timeout: boolean;
  /** Distinct title letters that were never guessed. */
  missing: number;
}

interface Ctx {
  s: { gamesPlayed: number; roundsWon: number; bestStreak: number; highscore: number };
  /** Achievements held, including any unlocked earlier in this same evaluation. */
  count: number;
  ev: AwardEvent;
  won: WonInfo | null;
  lost: LostInfo | null;
}

interface Def {
  id: string;
  test: (c: Ctx) => boolean;
}

type CounterStat = keyof Ctx['s'];

const counter = (id: string, stat: CounterStat, target: number): Def => ({ id, test: (c) => c.s[stat] >= target });
const age = (id: string, days: number): Def => ({
  id,
  test: (c) => c.ev.kind === 'start' && c.ev.now - c.ev.createdAt >= days * DAY_MS,
});
const gap = (id: string, days: number): Def => ({
  id,
  test: (c) => c.ev.kind === 'start' && c.s.gamesPlayed > 1 && c.ev.now - c.ev.lastActiveAt >= days * DAY_MS,
});
const meta = (id: string, target: number): Def => ({ id, test: (c) => c.count >= target });
const won = (id: string, fn: (w: WonInfo) => boolean): Def => ({ id, test: (c) => c.won !== null && fn(c.won) });
const lost = (id: string, fn: (l: LostInfo) => boolean): Def => ({ id, test: (c) => c.lost !== null && fn(c.lost) });

const flawless = (w: WonInfo) => w.lives === 6;
const lettersIn = (title: string) => title.replace(/ /g, '');

// prettier-ignore
export const CATALOG: readonly Def[] = [
  // ---- rounds won ----
  counter('rounds_1', 'roundsWon', 1),
  counter('rounds_5', 'roundsWon', 5),
  counter('rounds_10', 'roundsWon', 10),
  counter('rounds_25', 'roundsWon', 25),
  counter('rounds_50', 'roundsWon', 50),
  counter('rounds_100', 'roundsWon', 100),
  counter('rounds_250', 'roundsWon', 250),
  counter('rounds_500', 'roundsWon', 500),
  counter('rounds_1000', 'roundsWon', 1000),
  counter('rounds_2500', 'roundsWon', 2500),
  counter('rounds_5000', 'roundsWon', 5000),
  counter('rounds_10000', 'roundsWon', 10000),
  counter('rounds_25000', 'roundsWon', 25000),
  // ---- games played ----
  counter('games_1', 'gamesPlayed', 1),
  counter('games_5', 'gamesPlayed', 5),
  counter('games_10', 'gamesPlayed', 10),
  counter('games_25', 'gamesPlayed', 25),
  counter('games_50', 'gamesPlayed', 50),
  counter('games_100', 'gamesPlayed', 100),
  counter('games_250', 'gamesPlayed', 250),
  counter('games_500', 'gamesPlayed', 500),
  counter('games_1000', 'gamesPlayed', 1000),
  counter('games_2500', 'gamesPlayed', 2500),
  counter('games_5000', 'gamesPlayed', 5000),
  // ---- best streak ----
  counter('streak_2', 'bestStreak', 2),
  counter('streak_3', 'bestStreak', 3),
  counter('streak_5', 'bestStreak', 5),
  counter('streak_7', 'bestStreak', 7),
  counter('streak_10', 'bestStreak', 10),
  counter('streak_12', 'bestStreak', 12),
  counter('streak_15', 'bestStreak', 15),
  counter('streak_20', 'bestStreak', 20),
  counter('streak_25', 'bestStreak', 25),
  counter('streak_30', 'bestStreak', 30),
  counter('streak_40', 'bestStreak', 40),
  counter('streak_50', 'bestStreak', 50),
  counter('streak_100', 'bestStreak', 100),
  // ---- highscore ----
  counter('score_50', 'highscore', 50),
  counter('score_100', 'highscore', 100),
  counter('score_250', 'highscore', 250),
  counter('score_500', 'highscore', 500),
  counter('score_1000', 'highscore', 1000),
  counter('score_1500', 'highscore', 1500),
  counter('score_2000', 'highscore', 2000),
  counter('score_3000', 'highscore', 3000),
  counter('score_5000', 'highscore', 5000),
  counter('score_7500', 'highscore', 7500),
  counter('score_10000', 'highscore', 10000),
  counter('score_15000', 'highscore', 15000),
  // ---- loyalty (evaluated when a game starts) ----
  age('age_7', 7),
  age('age_30', 30),
  age('age_90', 90),
  age('age_180', 180),
  age('age_365', 365),
  gap('gap_7', 7),
  gap('gap_30', 30),
  // ---- collector ----
  meta('meta_25', 25),
  meta('meta_50', 50),
  meta('meta_all', 94),
  // ---- skill ----
  won('spotless', flawless),
  won('hot_hands', (w) => flawless(w) && w.keys.length >= 9),
  won('flawless_r5', (w) => flawless(w) && w.round >= 5),
  won('flawless_r10', (w) => flawless(w) && w.round >= 10),
  won('flawless_r20', (w) => flawless(w) && w.round >= 20),
  won('smooth', (w) => flawless(w) && w.elapsedMs <= 10_000),
  won('one_guess', (w) => w.keys.length === 2),
  won('clutch', (w) => w.lives === 1),
  won('clutch_r5', (w) => w.lives === 1 && w.round >= 5),
  won('clutch_r10', (w) => w.lives === 1 && w.round >= 10),
  won('buzzer', (w) => w.timeLeft <= 3),
  won('photo_finish', (w) => w.timeLeft <= 1),
  // ---- speed ----
  won('speed_10', (w) => w.elapsedMs <= 10_000),
  won('speed_5', (w) => w.elapsedMs <= 5_000),
  // ---- jackpots ----
  won('jackpot_100', (w) => w.gain >= 100),
  won('jackpot_200', (w) => w.gain >= 200),
  won('jackpot_400', (w) => w.gain >= 400),
  // ---- titles ----
  won('letter_z', (w) => w.title.includes('z')),
  won('letter_x', (w) => w.title.includes('x')),
  won('letter_q', (w) => w.title.includes('q')),
  won('letter_j', (w) => w.title.includes('j')),
  won('title_digit', (w) => /\d/.test(w.title)),
  won('title_long', (w) => w.title.length >= 25),
  won('title_tiny', (w) => lettersIn(w.title).length <= 3),
  won('many_guesses', (w) => w.keys.length - 1 >= 14),
  won('alphabetical', (w) => {
    const g = w.keys.slice(1);
    return g.length >= 4 && g.every((k, i) => i === 0 || g[i - 1] < k);
  }),
  won('vowel_movement', (w) => 'aeiou'.split('').every((v) => w.keys.slice(0, 6).includes(v))),
  // ---- heartbreak ----
  lost('dead_arrival', (l) => l.round === 1),
  lost('so_close', (l) => l.missing === 1),
  lost('zero_six', (l) => !l.timeout && l.keys.length === 7),
  lost('sleepwalker', (l) => l.timeout && l.keys.length === 1),
  lost('overthinker', (l) => l.timeout && l.lives >= 5),
  lost('heartbreak', (l) => l.score >= 300),
  lost('fall_r10', (l) => l.round >= 10),
  lost('fall_r25', (l) => l.round >= 25),
  lost('out_of_time', (l) => l.timeout && l.round >= 5),
];

export const CATALOG_SIZE = CATALOG.length;

// ---------------------------------------------------------------------------
// Evaluation
// ---------------------------------------------------------------------------
function wonInfo(prev: GameState, next: GameState, now: number): WonInfo {
  return {
    round: next.round,
    lives: next.lives,
    timeLeft: timeLeftSeconds(prev.roundStartedAt, now),
    elapsedMs: now - prev.roundStartedAt,
    keys: next.guessedKeys,
    title: next.title.toLowerCase(),
    gain: next.score - prev.score,
  };
}

function lostInfo(next: GameState, timeout: boolean): LostInfo {
  const guessed = new Set(next.guessedKeys);
  return {
    round: next.round,
    lives: next.lives,
    keys: next.guessedKeys,
    score: next.score,
    timeout,
    missing: new Set([...next.title.toLowerCase().replace(/ /g, '')].filter((ch) => !guessed.has(ch))).size,
  };
}

const parseMask = (hex: string): bigint => {
  try {
    return BigInt(`0x${hex || '0'}`);
  } catch {
    return 0n;
  }
};

export interface Award {
  /** Ids unlocked by this event, in catalog order. */
  ids: string[];
  /** Bitset before and after (hex), and the new total, for the guarded write. */
  previousMask: string;
  mask: string;
  count: number;
}

/** Pure: which achievements does this event newly unlock for a player holding `row.achievements`? */
export function evaluateAchievements(row: StatsRow, ev: AwardEvent): Award | null {
  const held = parseMask(row.achievements);
  let mask = held;
  let count = row.achievement_count;
  const ctx: Ctx = {
    s: {
      gamesPlayed: row.games_played,
      roundsWon: row.rounds_won,
      bestStreak: row.best_streak,
      highscore: row.highscore,
    },
    count,
    ev,
    won: ev.kind === 'won' ? wonInfo(ev.prev, ev.next, ev.now) : null,
    lost: ev.kind === 'lost' ? lostInfo(ev.next, ev.timeout) : null,
  };

  const ids: string[] = [];
  // Repeat while meta achievements (which depend on the running count) may newly qualify.
  for (let pass = 0; pass < 4; pass++) {
    let found = false;
    for (let i = 0; i < CATALOG.length; i++) {
      const bit = 1n << BigInt(i);
      if (mask & bit) continue;
      ctx.count = count;
      if (!CATALOG[i].test(ctx)) continue;
      mask |= bit;
      count++;
      ids.push(CATALOG[i].id);
      found = true;
    }
    if (!found) break;
  }
  if (!ids.length) return null;
  return { ids, previousMask: held.toString(16), mask: mask.toString(16), count };
}

/**
 * One round-trip, only when something unlocked. The first statement is an optimistic guard on the
 * previous bitset; the inserts only run if it applied (`changes() = 1`), so a raced write is a no-op.
 */
export function persistAwardStmts(db: D1Database, uid: string, award: Award, now: number): D1PreparedStatement[] {
  return [
    db
      .prepare('UPDATE statistics SET achievements = ?, achievement_count = ? WHERE uid = ? AND achievements = ?')
      .bind(award.mask, award.count, uid, award.previousMask),
    db
      .prepare(
        `INSERT OR IGNORE INTO user_achievements (uid, achievement_id, unlocked_at)
         SELECT ?, value, ? FROM json_each(?) WHERE changes() = 1`,
      )
      .bind(uid, now, JSON.stringify(award.ids)),
  ];
}

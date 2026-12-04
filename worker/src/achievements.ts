import { ACHIEVEMENTS, type CounterAchievement, type EventAchievementId } from '@hangman/shared';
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
 * The catalog itself (ids, order, display data, counter targets) lives in @hangman/shared
 * (shared/src/content/achievements.ts) and is APPEND ONLY: an entry's position is its bit in
 * `statistics.achievements`. This file only adds the unlock rules for non-counter entries.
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

type Rule = (c: Ctx) => boolean;

const age = (days: number): Rule => (c) => c.ev.kind === 'start' && c.ev.now - c.ev.createdAt >= days * DAY_MS;
const gap = (days: number): Rule => (c) =>
  c.ev.kind === 'start' && c.s.gamesPlayed > 1 && c.ev.now - c.ev.lastActiveAt >= days * DAY_MS;
const won = (fn: (w: WonInfo) => boolean): Rule => (c) => c.won !== null && fn(c.won);
const lost = (fn: (l: LostInfo) => boolean): Rule => (c) => c.lost !== null && fn(c.lost);

const flawless = (w: WonInfo) => w.lives === 6;
const lettersIn = (title: string) => title.replace(/ /g, '');

/** Counter-based entries (stat/target in the shared catalog). `count` = achievements held. */
const counterRule = ({ stat, target }: CounterAchievement): Rule =>
  stat === 'count' ? (c) => c.count >= target : (c) => c.s[stat] >= target;

/**
 * Unlock rules for every achievement that isn't a plain counter. Typed against the shared catalog,
 * so a missing or unknown id is a compile error.
 */
// prettier-ignore
const EVENT_RULES: Record<EventAchievementId, Rule> = {
  // ---- loyalty (evaluated when a game starts) ----
  age_7: age(7),
  age_30: age(30),
  age_90: age(90),
  age_180: age(180),
  age_365: age(365),
  gap_7: gap(7),
  gap_30: gap(30),
  // ---- skill ----
  spotless: won(flawless),
  hot_hands: won((w) => flawless(w) && w.keys.length >= 9),
  flawless_r5: won((w) => flawless(w) && w.round >= 5),
  flawless_r10: won((w) => flawless(w) && w.round >= 10),
  flawless_r20: won((w) => flawless(w) && w.round >= 20),
  smooth: won((w) => flawless(w) && w.elapsedMs <= 10_000),
  one_guess: won((w) => w.keys.length === 2),
  clutch: won((w) => w.lives === 1),
  clutch_r5: won((w) => w.lives === 1 && w.round >= 5),
  clutch_r10: won((w) => w.lives === 1 && w.round >= 10),
  buzzer: won((w) => w.timeLeft <= 3),
  photo_finish: won((w) => w.timeLeft <= 1),
  // ---- speed ----
  speed_10: won((w) => w.elapsedMs <= 10_000),
  speed_5: won((w) => w.elapsedMs <= 5_000),
  // ---- jackpots ----
  jackpot_100: won((w) => w.gain >= 100),
  jackpot_200: won((w) => w.gain >= 200),
  jackpot_400: won((w) => w.gain >= 400),
  // ---- titles ----
  letter_z: won((w) => w.title.includes('z')),
  letter_x: won((w) => w.title.includes('x')),
  letter_q: won((w) => w.title.includes('q')),
  letter_j: won((w) => w.title.includes('j')),
  title_digit: won((w) => /\d/.test(w.title)),
  title_long: won((w) => w.title.length >= 25),
  title_tiny: won((w) => lettersIn(w.title).length <= 3),
  many_guesses: won((w) => w.keys.length - 1 >= 14),
  alphabetical: won((w) => {
    const g = w.keys.slice(1);
    return g.length >= 4 && g.every((k, i) => i === 0 || g[i - 1] < k);
  }),
  vowel_movement: won((w) => 'aeiou'.split('').every((v) => w.keys.slice(0, 6).includes(v))),
  // ---- heartbreak ----
  dead_arrival: lost((l) => l.round === 1),
  so_close: lost((l) => l.missing === 1),
  zero_six: lost((l) => !l.timeout && l.keys.length === 7),
  sleepwalker: lost((l) => l.timeout && l.keys.length === 1),
  overthinker: lost((l) => l.timeout && l.lives >= 5),
  heartbreak: lost((l) => l.score >= 300),
  fall_r10: lost((l) => l.round >= 10),
  fall_r25: lost((l) => l.round >= 25),
  out_of_time: lost((l) => l.timeout && l.round >= 5),
};

/** Evaluation order = the shared catalog's order; an entry's index is its bit in the bitset. */
export const CATALOG: readonly Def[] = ACHIEVEMENTS.map((a) => ({
  id: a.id,
  test: 'stat' in a ? counterRule(a) : EVENT_RULES[a.id],
}));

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

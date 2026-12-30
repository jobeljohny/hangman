import { RANK_CAP } from '@hangman/shared';

/**
 * The global rank of the `statistics` row aliased `alias`: 1 + the players with a higher highscore,
 * counting at most `RANK_CAP` of them (so `RANK_CAP + 1` = "below the cap"). D1 bills one row read per
 * index entry counted, so an uncapped count would cost every lower-ranked player one read per player
 * ahead of them; the cap bounds it. Uses `idx_stats_leaderboard`.
 */
export function rankSql(alias: string): string {
  return `((SELECT COUNT(*) FROM (SELECT 1 FROM statistics o WHERE o.highscore > ${alias}.highscore LIMIT ${RANK_CAP})) + 1)`;
}

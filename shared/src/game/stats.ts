import type { UserStatistic } from '../api/types';

export interface StatsSummary {
  /** Every finished game ends with exactly one lost round. */
  roundsLost: number;
  roundsPlayed: number;
  /** 0..1 share of rounds won (0 when nothing was played). */
  wonRatio: number;
  /** Rounds won per game, one decimal. */
  avgWinsPerGame: number;
}

/** Values the stats screens derive from the raw counters of GET /api/me/stats. */
export function summarizeStats(s: Pick<UserStatistic, 'gamesPlayed' | 'roundsWon'>): StatsSummary {
  const roundsLost = s.gamesPlayed;
  const roundsPlayed = s.roundsWon + roundsLost;
  return {
    roundsLost,
    roundsPlayed,
    wonRatio: roundsPlayed ? s.roundsWon / roundsPlayed : 0,
    avgWinsPerGame: s.gamesPlayed ? Math.round((10 * s.roundsWon) / s.gamesPlayed) / 10 : 0,
  };
}

/**
 * How long after a round ends before GET /api/me/stats reflects it. The result reaches the player
 * over the WebSocket first and is recorded a moment later, so stats fetched sooner can lag a round.
 */
export const STATS_SETTLE_MS = 1_500;

/**
 * Global ranks are exact up to this place. Counting the players above you costs one row read per
 * player, so the server stops counting here and reports `RANK_CAP + 1` for everyone below.
 */
export const RANK_CAP = 500;

/** A global rank for display: `"42"`, or `"500+"` past the cap. No `#`: callers add their own. */
export function formatRank(rank: number): string {
  return rank > RANK_CAP ? `${RANK_CAP}+` : String(rank);
}

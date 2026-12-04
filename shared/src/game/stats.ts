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

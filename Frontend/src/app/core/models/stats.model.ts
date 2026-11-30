import { UserStatistic } from './user-statistics.model';

/** Row of GET /api/me/achievements. */
export interface UnlockedAchievement {
  id: string;
  unlockedAt: number;
}

export interface UserStat {
  statistics: UserStatistic;
  rank: number;
}

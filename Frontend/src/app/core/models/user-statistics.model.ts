/** Row of GET /api/leaderboard. */
export interface LeaderboardEntry {
  username: string;
  highscore: number;
  gamesPlayed: number;
  roundsWon: number;
  bestStreak: number;
  /** Number of achievements unlocked. */
  achievements: number;
}

/** `statistics` object of GET /api/me/stats. */
export interface UserStatistic extends LeaderboardEntry {
  firstName: string | null;
  lastName: string | null;
  currentStreak: number;
}

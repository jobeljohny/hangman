/**
 * Response and request shapes of the Worker API (`/api/*`). The Worker produces them and the web
 * and mobile apps consume them, so a change here is a contract change.
 * Installed mobile apps lag behind deploys: only ever ADD optional fields, never rename or remove.
 */

export type GameStatus = 'active' | 'round_won' | 'lost';
export type GuessOutcome = 'correct' | 'wrong' | 'repeat' | 'timeout';

/** Response body of every /api/games/* endpoint. */
export interface GameView {
  round: number;
  score: number;
  lives: number;
  maxLives: number;
  /** Masked title: '_' unguessed, '/' for spaces. */
  template: string;
  revealedKey: string;
  guessedKeys: string[];
  wrongKeys: string[];
  hasDigit: boolean;
  status: GameStatus;
  roundsWon: number;
  timeLeft: number;
  roundSeconds: number;
  /** Clue: release year of the movie. Absent when unknown. */
  year?: number;
  /** Clue: up to two genre names, e.g. ['Action', 'Science Fiction']. Absent when unknown. */
  genres?: string[];
  /** Only present once the round is over. */
  answer?: string;
  outcome?: GuessOutcome;
  /** /games/guess only: the (lowercased) key this response answers. */
  key?: string;
  /** Achievement ids unlocked by this request (signed-in runs only; absent when none). */
  newAchievements?: string[];
  /** Logged-in runs. */
  sessionId?: string;
  /** Guest runs (never saved): encrypted state, echoed back on every call. */
  stateToken?: string;
}

/** Identifies the run in every /api/games/* request after `start`. */
export interface GameRef {
  sessionId?: string;
  stateToken?: string;
}

export interface Profile {
  uid: string;
  username: string;
  firstName: string | null;
  lastName: string | null;
  role: 'user' | 'admin';
}

export type UsernameProblem = 'INVALID_FORMAT' | 'RESERVED';

export interface UsernameCheck {
  available: boolean;
  reason?: UsernameProblem | 'TAKEN';
}

export interface CreateProfileBody {
  username: string;
  firstName: string;
  lastName: string;
}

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

/** GET /api/me/stats. */
export interface UserStat {
  statistics: UserStatistic;
  rank: number;
}

/** Row of GET /api/me/achievements. */
export interface UnlockedAchievement {
  id: string;
  unlockedAt: number;
}

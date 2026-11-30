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
  /** Only present once the round is over. */
  answer?: string;
  outcome?: GuessOutcome;
  /** Achievement ids unlocked by this request (signed-in runs only; absent when none). */
  newAchievements?: string[];
  /** Logged-in runs. */
  sessionId?: string;
  /** Guest runs (never saved): encrypted state, echoed back on every call. */
  stateToken?: string;
}

export interface GameRef {
  sessionId?: string;
  stateToken?: string;
}

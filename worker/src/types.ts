import type { GameStatus } from '@hangman/shared';

export interface Env {
  DB: D1Database;
  FIREBASE_PROJECT_ID: string;
  GAME_SECRET: string;
}

export interface AuthUser {
  uid: string;
  email?: string;
  name?: string;
}

export type AppEnv = {
  Bindings: Env;
  Variables: { authUser: AuthUser | null };
};

export type { GameStatus };

/** Canonical in-memory game state, shared by the guest (JWE) and logged-in (D1) paths. */
export interface GameState {
  /** Unique per run. */
  sessionId: string;
  movieId: number;
  title: string;
  round: number;
  score: number;
  lives: number;
  revealedKey: string;
  guessedKeys: string[];
  usedMovieIds: number[];
  roundStartedAt: number;
  status: GameStatus;
}

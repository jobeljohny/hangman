import type { GameStatus } from '@hangman/shared';
import type { DuelRoom } from './duel-room';
import type { GuestGame } from './guest-game';
import type { PlayerGame } from './player-game';

export interface Env {
  DB: D1Database;
  FIREBASE_PROJECT_ID: string;
  GAME_SECRET: string;
  /** One Durable Object per signed-in player holding the active run (see docs/realtime/PLAN.md). */
  PLAYER: DurableObjectNamespace<PlayerGame>;
  /** One Durable Object per duel room, keyed by room code (see docs/duel/PLAN.md). */
  DUEL: DurableObjectNamespace<DuelRoom>;
  /** One Durable Object per guest game socket (`newUniqueId`); stores nothing. */
  GUEST: DurableObjectNamespace<GuestGame>;
  /** Comma-separated extra origins allowed to open the game WebSocket (the request's own origin always is). */
  WS_ALLOWED_ORIGINS?: string;
}

export interface AuthUser {
  uid: string;
  email?: string;
  name?: string;
}

export type AppEnv = {
  Bindings: Env;
  Variables: { authUser: AuthUser | null; timing: ServerTiming };
};

/** Collects `Server-Timing` entries for one request (P0 latency measurements). */
export class ServerTiming {
  private readonly entries: { name: string; ms: number }[] = [];
  private readonly started = performance.now();

  add(name: string, ms: number) {
    const existing = this.entries.find((e) => e.name === name);
    if (existing) existing.ms += ms;
    else this.entries.push({ name, ms });
  }

  /**
   * Runs `work` and records its duration under `name`. Takes a thunk, not a promise: Durable Object
   * RPC promises are themselves callable, so a "promise or function" signature can't tell them apart.
   */
  async time<T>(name: string, work: () => Promise<T>): Promise<T> {
    const t0 = performance.now();
    try {
      return await work();
    } finally {
      this.add(name, performance.now() - t0);
    }
  }

  header(): string {
    const total = performance.now() - this.started;
    return [...this.entries, { name: 'total', ms: total }].map((e) => `${e.name};dur=${e.ms.toFixed(1)}`).join(', ');
  }
}

export type { GameStatus };

/** Canonical in-memory game state, shared by the guest (JWE) and logged-in (D1) paths. */
export interface GameState {
  /** Unique per run. */
  sessionId: string;
  movieId: number;
  title: string;
  /** Clue: release year of the current movie (absent/null if unknown; older guest tokens lack it). */
  year?: number | null;
  /** Clue: up to two genre names joined by ", " (absent/null if unknown). */
  genres?: string | null;
  round: number;
  score: number;
  lives: number;
  revealedKey: string;
  guessedKeys: string[];
  usedMovieIds: number[];
  roundStartedAt: number;
  status: GameStatus;
}

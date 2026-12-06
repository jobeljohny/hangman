import { Injectable, computed, signal } from '@angular/core';
import {
  GameRef,
  GameView,
  MAX_LIVES,
  ROUND_SECONDS,
  clueText,
  correctKeys,
  nextRunRef,
  requestRef,
  roundPoints,
} from '@hangman/shared';

/**
 * Client mirror of the server-authoritative run. Nothing here decides the outcome
 * of a guess; it only exposes what the Worker returned. Provided per game page, so
 * every visit starts from a clean slate.
 */
@Injectable()
export class GameStateService {
  private readonly view = signal<GameView | null>(null);
  private readonly _pendingKeys = signal<ReadonlySet<string>>(new Set());
  private readonly _roundPoints = signal(0);
  /** `sessionId` for saved runs; guest runs (unsaved) carry an encrypted `stateToken` instead. Memory only. */
  private runRef: GameRef = {};

  readonly loaded = computed(() => this.view() !== null);
  readonly status = computed(() => this.view()?.status ?? 'loading');
  readonly isActive = computed(() => this.status() === 'active');
  readonly round = computed(() => this.view()?.round ?? 1);
  readonly score = computed(() => this.view()?.score ?? 0);
  readonly roundsWon = computed(() => this.view()?.roundsWon ?? 0);
  readonly lives = computed(() => this.view()?.lives ?? MAX_LIVES);
  readonly maxLives = computed(() => this.view()?.maxLives ?? MAX_LIVES);
  readonly roundSeconds = computed(() => this.view()?.roundSeconds ?? ROUND_SECONDS);
  readonly template = computed(() => this.view()?.template ?? '');
  readonly guessedKeys = computed(() => this.view()?.guessedKeys ?? []);
  readonly wrongKeys = computed(() => this.view()?.wrongKeys ?? []);
  readonly correctKeys = computed(() => correctKeys({ guessedKeys: this.guessedKeys(), wrongKeys: this.wrongKeys() }));
  readonly hasDigit = computed(() => this.view()?.hasDigit ?? false);
  /** Movie clue: release year and up to two genres (either may be missing). */
  readonly year = computed(() => this.view()?.year ?? null);
  readonly genres = computed(() => this.view()?.genres ?? []);
  /** The clue as one line ("1999 · Action, Drama"), '' when the movie has none. */
  readonly clue = computed(() => {
    const v = this.view();
    return v ? clueText(v) : '';
  });
  readonly answer = computed(() => this.view()?.answer ?? '');
  readonly wrongCount = computed(() => this.maxLives() - this.lives());
  /** Guest runs stay unsaved even if the player signs in mid-run. */
  readonly isGuestRun = computed(() => this.view() !== null && this.runRef.sessionId === undefined);
  /** Keys sent to the server but not answered yet (dedupes double taps, greys out keys optimistically). */
  readonly pendingKeys = this._pendingKeys.asReadonly();
  /** Points earned by the round that was just won. */
  readonly roundPoints = this._roundPoints.asReadonly();

  get ref(): GameRef {
    return requestRef(this.runRef);
  }

  apply(view: GameView) {
    this._roundPoints.set(roundPoints(this.view()?.score ?? 0, view));
    // Set before the view signal, so `isGuestRun` recomputes against the new ref.
    this.runRef = nextRunRef(this.runRef, view);
    this.view.set(view);
  }

  markPending(key: string) {
    this._pendingKeys.update((set) => new Set(set).add(key));
  }

  clearPending(key?: string) {
    this._pendingKeys.update((set) => {
      if (key === undefined) return new Set();
      const next = new Set(set);
      next.delete(key);
      return next;
    });
  }

  reset() {
    this.view.set(null);
    this._pendingKeys.set(new Set());
    this._roundPoints.set(0);
    this.runRef = {};
  }
}

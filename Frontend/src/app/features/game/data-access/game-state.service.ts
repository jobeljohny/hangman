import { Injectable, computed, signal } from '@angular/core';
import { DEFAULT_LIVES, DEFAULT_ROUND_SECONDS } from '../../../core/config/game.config';
import { GameRef, GameView } from '../../../core/models/game.model';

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
  /** Guest runs only (unsaved): encrypted state echoed back on every call. Memory only. */
  private stateToken?: string;
  private sessionId?: string;

  readonly loaded = computed(() => this.view() !== null);
  readonly status = computed(() => this.view()?.status ?? 'loading');
  readonly isActive = computed(() => this.status() === 'active');
  readonly round = computed(() => this.view()?.round ?? 1);
  readonly score = computed(() => this.view()?.score ?? 0);
  readonly roundsWon = computed(() => this.view()?.roundsWon ?? 0);
  readonly lives = computed(() => this.view()?.lives ?? DEFAULT_LIVES);
  readonly maxLives = computed(() => this.view()?.maxLives ?? DEFAULT_LIVES);
  readonly roundSeconds = computed(() => this.view()?.roundSeconds ?? DEFAULT_ROUND_SECONDS);
  readonly template = computed(() => this.view()?.template ?? '');
  readonly guessedKeys = computed(() => this.view()?.guessedKeys ?? []);
  readonly wrongKeys = computed(() => this.view()?.wrongKeys ?? []);
  readonly correctKeys = computed(() => {
    const wrong = new Set(this.wrongKeys());
    return this.guessedKeys().filter((k) => !wrong.has(k));
  });
  readonly hasDigit = computed(() => this.view()?.hasDigit ?? false);
  readonly answer = computed(() => this.view()?.answer ?? '');
  readonly wrongCount = computed(() => this.maxLives() - this.lives());
  /** Guest runs stay unsaved even if the player signs in mid-run. */
  readonly isGuestRun = computed(() => this.sessionId === undefined && this.view() !== null);
  /** Keys sent to the server but not answered yet (dedupes double taps, greys out keys optimistically). */
  readonly pendingKeys = this._pendingKeys.asReadonly();
  /** Points earned by the round that was just won. */
  readonly roundPoints = this._roundPoints.asReadonly();

  get ref(): GameRef {
    return this.sessionId ? { sessionId: this.sessionId } : { stateToken: this.stateToken };
  }

  apply(view: GameView) {
    const previousScore = this.view()?.score ?? 0;
    this._roundPoints.set(view.status === 'round_won' ? view.score - previousScore : 0);
    if (view.sessionId) this.sessionId = view.sessionId;
    if (view.stateToken) {
      this.stateToken = view.stateToken;
      this.sessionId = undefined;
    }
    if (view.status === 'lost') this.stateToken = undefined;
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
    this.sessionId = undefined;
    this.stateToken = undefined;
  }
}

import { Injectable, computed, signal } from '@angular/core';
import { GameSnapshot, MAX_LIVES, ROUND_SECONDS, clueText, correctKeys } from '@hangman/shared';

const NO_KEYS: ReadonlySet<string> = new Set();

/**
 * Client mirror of the server-authoritative run, as signals for the templates. Nothing here decides
 * the outcome of a guess: it only exposes the shared `GameSession`'s latest snapshot (which in turn
 * only holds what the Worker returned). Provided per game page, so every visit starts clean.
 */
@Injectable()
export class GameStateService {
  private readonly snapshot = signal<GameSnapshot | null>(null);
  private readonly view = computed(() => this.snapshot()?.view ?? null);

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
  readonly isGuestRun = computed(() => this.view() !== null && (this.snapshot()?.isGuestRun ?? false));
  /** Keys sent to the server but not answered yet (dedupes double taps, greys out keys optimistically). */
  readonly pendingKeys = computed(() => this.snapshot()?.pendingKeys ?? NO_KEYS);
  /** Points earned by the round that was just won. */
  readonly roundPoints = computed(() => this.snapshot()?.roundPoints ?? 0);
  /** Signed-in `start` reply only: lifetime totals as the run began (null on any other view). */
  readonly lifetime = computed(() => this.view()?.lifetime ?? null);
  /** The game connection dropped and is coming back (guesses are kept and re-sent). */
  readonly reconnecting = computed(() => this.snapshot()?.reconnecting ?? false);

  sync(snapshot: GameSnapshot) {
    this.snapshot.set(snapshot);
  }
}

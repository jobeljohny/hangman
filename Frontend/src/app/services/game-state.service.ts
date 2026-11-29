import { Injectable, computed, signal } from '@angular/core';
import { GameConfig } from '../enums/config';
import { GameRef, GameStatus, GameView } from '../Models/game.model';

type RunMode = 'guest' | 'user';

/**
 * Client mirror of the server-authoritative run. Nothing here decides the
 * outcome of a guess; it only renders what the Worker returns.
 */
@Injectable({
  providedIn: 'root',
})
export class GameStateService {
  // Run-level (read by the scorebar).
  readonly round = signal(1);
  readonly score = signal(0);
  readonly roundsWon = signal(0);
  readonly mode = signal<RunMode>('guest');
  private sessionId?: string;
  /** Guest runs only (unsaved). Kept in memory, never persisted. */
  private stateToken?: string;

  // Round-level.
  readonly status = signal<GameStatus | 'loading'>('loading');
  readonly template = signal('');
  readonly lives = signal<number>(GameConfig.LIVES);
  readonly maxLives = signal<number>(GameConfig.LIVES);
  readonly guessedKeys = signal<string[]>([]);
  readonly wrongKeys = signal<string[]>([]);
  readonly hasDigit = signal(false);
  readonly answer = signal('');

  readonly isActive = computed(() => this.status() === 'active');

  get ref(): GameRef {
    return this.mode() === 'guest' ? { stateToken: this.stateToken } : { sessionId: this.sessionId };
  }

  apply(view: GameView) {
    this.round.set(view.round);
    this.score.set(view.score);
    this.roundsWon.set(view.roundsWon);
    this.status.set(view.status);
    this.template.set(view.template);
    this.lives.set(view.lives);
    this.maxLives.set(view.maxLives);
    this.guessedKeys.set(view.guessedKeys);
    this.wrongKeys.set(view.wrongKeys);
    this.hasDigit.set(view.hasDigit);
    this.answer.set(view.answer ?? '');
    if (view.sessionId) {
      this.mode.set('user');
      this.sessionId = view.sessionId;
    }
    if (view.stateToken) {
      this.mode.set('guest');
      this.stateToken = view.stateToken;
    }
    if (view.status === 'lost') this.stateToken = undefined;
  }

  reset() {
    this.round.set(1);
    this.score.set(0);
    this.roundsWon.set(0);
    this.mode.set('guest');
    this.sessionId = undefined;
    this.stateToken = undefined;
    this.status.set('loading');
    this.template.set('');
    this.lives.set(GameConfig.LIVES);
    this.guessedKeys.set([]);
    this.wrongKeys.set([]);
    this.hasDigit.set(false);
    this.answer.set('');
  }
}

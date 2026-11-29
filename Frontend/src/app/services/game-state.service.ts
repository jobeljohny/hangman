import { Injectable } from '@angular/core';
import { GameConfig } from '../enums/config';
import { GameRef, GameStatus, GameView } from '../Models/game.model';

/**
 * Client mirror of the server-authoritative run. Nothing here decides the
 * outcome of a guess; it only renders what the Worker returns.
 */
@Injectable({
  providedIn: 'root',
})
export class GameStateService {
  // Run-level (read by the scorebar).
  Round = 1;
  Score = 0;
  roundsWon = 0;
  mode: 'guest' | 'user' = 'guest';
  sessionId?: string;
  /** Guest runs only (unsaved). Kept in memory, never persisted. */
  stateToken?: string;

  // Round-level.
  status: GameStatus | 'loading' = 'loading';
  template = '';
  lives: number = GameConfig.LIVES;
  maxLives: number = GameConfig.LIVES;
  guessedKeys: string[] = [];
  wrongKeys: string[] = [];
  hasDigit = false;
  answer = '';

  get ref(): GameRef {
    return this.mode === 'guest' ? { stateToken: this.stateToken } : { sessionId: this.sessionId };
  }

  get isActive(): boolean {
    return this.status === 'active';
  }

  apply(view: GameView) {
    this.Round = view.round;
    this.Score = view.score;
    this.roundsWon = view.roundsWon;
    this.status = view.status;
    this.template = view.template;
    this.lives = view.lives;
    this.maxLives = view.maxLives;
    this.guessedKeys = view.guessedKeys;
    this.wrongKeys = view.wrongKeys;
    this.hasDigit = view.hasDigit;
    this.answer = view.answer ?? '';
    if (view.sessionId) {
      this.mode = 'user';
      this.sessionId = view.sessionId;
    }
    if (view.stateToken) {
      this.mode = 'guest';
      this.stateToken = view.stateToken;
    }
    if (view.status === 'lost') this.stateToken = undefined;
  }

  reset() {
    this.Round = 1;
    this.Score = 0;
    this.roundsWon = 0;
    this.mode = 'guest';
    this.sessionId = undefined;
    this.stateToken = undefined;
    this.status = 'loading';
    this.template = '';
    this.lives = GameConfig.LIVES;
    this.guessedKeys = [];
    this.wrongKeys = [];
    this.hasDigit = false;
    this.answer = '';
  }
}

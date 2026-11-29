import { Injectable } from '@angular/core';
import { KeyStates } from '../Classes/key-states';

/** Virtual keypad state for the current round. */
@Injectable({
  providedIn: 'root',
})
export class GameRoundService {
  keyMap = new KeyStates();

  /** Re-enables every key, then disables everything already guessed (incl. the free hint). */
  sync(guessedKeys: string[]) {
    this.keyMap.resetAllKeys();
    guessedKeys.forEach((k) => this.keyMap.disableKey(k));
  }

  enable(key: string) {
    this.keyMap.enableKey(key);
  }
}

import { signal } from '@angular/core';
import { keyMap, keySet, keyState } from '../enums/config';

/** Virtual keypad state. The key set is replaced (never mutated) on every change so signal readers update. */
export class KeyStates {
  readonly keys = signal<keySet>({
    numbers: this.initializeKeys(keyMap.numRow),
    topRow: this.initializeKeys(keyMap.topRow),
    middleRow: this.initializeKeys(keyMap.middleRow),
    bottomRow: this.initializeKeys(keyMap.bottomRow),
  });

  resetAllKeys() {
    this.update(() => true, true);
  }
  enableKey(key: string) {
    this.update((k) => k === key, true);
  }
  disableKey(key: string) {
    this.update((k) => k === key, false);
  }

  /** Sets `enabled` on every key matching `match`. */
  private update(match: (key: string) => boolean, enabled: boolean) {
    const mapRow = (row: keyState[]) => row.map((k) => (match(k.key) ? { ...k, enabled } : k));
    this.keys.update((keys) => ({
      numbers: mapRow(keys.numbers),
      topRow: mapRow(keys.topRow),
      middleRow: mapRow(keys.middleRow),
      bottomRow: mapRow(keys.bottomRow),
    }));
  }

  private initializeKeys(keyArray: string[]): keyState[] {
    return keyArray.map((key) => ({ key, enabled: true }));
  }
}

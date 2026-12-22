import { DOCUMENT } from '@angular/common';
import { Injectable, WritableSignal, effect, inject, signal } from '@angular/core';
import { safeStorage } from '../utils/safe-storage';

/** A boolean preference in localStorage (missing = the default). */
function persistedFlag(key: string, fallback: boolean): WritableSignal<boolean> {
  const saved = safeStorage.get(key);
  return signal(saved === null ? fallback : saved !== 'false');
}

const KEYS = {
  sound: 'sound',
  keyClicks: 'keyClicks',
  duelMusic: 'duelMusic',
  volume: 'volume',
  vibration: 'vibration',
  // Pre-dates the settings page (the game's own keyboard toggle wrote it): keep the key.
  keypad: 'keyboardToggleState',
  reduceMotion: 'reduceMotion',
} as const;

const DEFAULT_VOLUME = 80;

/**
 * Player preferences from the Settings page, saved in this browser's localStorage. Sound, vibration and
 * theme mirror the app (which keeps them in its own on-device store); the rest are web-only.
 * The theme lives in ThemeService.
 */
@Injectable({ providedIn: 'root' })
export class SettingsService {
  private readonly document = inject(DOCUMENT);

  /** Master switch for game sound effects. */
  readonly sound = persistedFlag(KEYS.sound, true);
  /** The tick on each on-screen key press. */
  readonly keyClicks = persistedFlag(KEYS.keyClicks, true);
  /** Duel VS sting and the between-rounds track. */
  readonly duelMusic = persistedFlag(KEYS.duelMusic, true);
  /** 0–100. */
  readonly volume = signal(this.initialVolume());
  /** Vibration feedback in the game (only where the browser can vibrate: mostly Android). */
  readonly vibration = persistedFlag(KEYS.vibration, true);
  /** On-screen keyboard on wide screens (phones always show it). */
  readonly keypad = persistedFlag(KEYS.keypad, true);
  /** Turn animations off site-wide, on top of the OS setting the styles already follow. */
  readonly reduceMotion = persistedFlag(KEYS.reduceMotion, false);

  constructor() {
    // Read by the global rule in styles/_base.scss (index.html sets it before first paint too).
    effect(() => {
      const root = this.document.documentElement;
      if (this.reduceMotion()) root.setAttribute('data-motion', 'reduce');
      else root.removeAttribute('data-motion');
    });
  }

  setFlag(name: 'sound' | 'keyClicks' | 'duelMusic' | 'vibration' | 'keypad' | 'reduceMotion', on: boolean) {
    this[name].set(on);
    safeStorage.set(KEYS[name], String(on));
  }

  setVolume(volume: number) {
    const v = Math.round(Math.min(100, Math.max(0, volume)));
    this.volume.set(v);
    safeStorage.set(KEYS.volume, String(v));
  }

  /** Back to the defaults (theme included, via ThemeService). */
  reset() {
    for (const name of ['sound', 'keyClicks', 'duelMusic', 'vibration', 'keypad'] as const) this.setFlag(name, true);
    this.setFlag('reduceMotion', false);
    this.setVolume(DEFAULT_VOLUME);
  }

  private initialVolume(): number {
    const saved = Number(safeStorage.get(KEYS.volume));
    return safeStorage.get(KEYS.volume) !== null && Number.isFinite(saved) ? Math.min(100, Math.max(0, saved)) : DEFAULT_VOLUME;
  }
}

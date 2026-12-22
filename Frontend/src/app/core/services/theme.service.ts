import { DOCUMENT } from '@angular/common';
import { DestroyRef, Injectable, computed, effect, inject, signal } from '@angular/core';
import { safeStorage } from '../utils/safe-storage';

export type Theme = 'dark' | 'light';
/** What the player picked in Settings: a fixed theme, or follow the OS (same options as the app). */
export type ThemePreference = Theme | 'system';

// Read before first paint by the inline script in index.html: keep the key and values in sync with it.
const STORAGE_KEY = 'theme';
const DARK_QUERY = '(prefers-color-scheme: dark)';

@Injectable({ providedIn: 'root' })
export class ThemeService {
  private readonly document = inject(DOCUMENT);
  private readonly media = typeof matchMedia === 'function' ? matchMedia(DARK_QUERY) : null;
  private readonly systemDark = signal(this.media?.matches ?? true);

  readonly preference = signal<ThemePreference>(this.initialPreference());
  /** The theme actually shown. */
  readonly theme = computed<Theme>(() => {
    const pref = this.preference();
    if (pref !== 'system') return pref;
    return this.systemDark() ? 'dark' : 'light';
  });

  constructor() {
    effect(() => {
      this.document.documentElement.setAttribute('data-theme', this.theme());
    });

    if (this.media) {
      const media = this.media;
      const onChange = (e: MediaQueryListEvent) => this.systemDark.set(e.matches);
      media.addEventListener('change', onChange);
      inject(DestroyRef).onDestroy(() => media.removeEventListener('change', onChange));
    }
  }

  setPreference(preference: ThemePreference) {
    this.preference.set(preference);
    safeStorage.set(STORAGE_KEY, preference);
  }

  /** Header shortcut: flips what is on screen (leaving "system" for a fixed theme). */
  toggle() {
    this.setPreference(this.theme() === 'dark' ? 'light' : 'dark');
  }

  private initialPreference(): ThemePreference {
    const saved = safeStorage.get(STORAGE_KEY);
    if (saved === 'dark' || saved === 'light' || saved === 'system') return saved;
    return 'dark';
  }
}

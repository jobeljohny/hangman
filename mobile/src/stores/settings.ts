import Storage from 'expo-sqlite/kv-store';
import { Appearance } from 'react-native';
import { create } from 'zustand';
import { createJSONStorage, persist, type StateStorage } from 'zustand/middleware';

export type ThemePreference = 'system' | 'light' | 'dark';

interface SettingsState {
  theme: ThemePreference;
  /** Game sound effects. */
  sound: boolean;
  /** Vibration feedback in the game. */
  haptics: boolean;
  setTheme: (theme: ThemePreference) => void;
  setSound: (on: boolean) => void;
  setHaptics: (on: boolean) => void;
}

/**
 * Synchronous storage: the store is hydrated before the first render, so the app never flashes the
 * wrong theme on launch.
 */
const syncStorage: StateStorage = {
  getItem: (key) => Storage.getItemSync(key),
  setItem: (key, value) => Storage.setItemSync(key, value),
  removeItem: (key) => {
    Storage.removeItemSync(key);
  },
};

/**
 * Overrides the color scheme for the whole app, native UI included (tab bar, dialogs, system bars),
 * so `useColorScheme()` is the single source everywhere.
 */
function applyTheme(theme: ThemePreference) {
  Appearance.setColorScheme(theme === 'system' ? 'auto' : theme);
}

export const useSettings = create<SettingsState>()(
  persist(
    (set) => ({
      theme: 'system',
      sound: true,
      haptics: true,
      setTheme: (theme) => {
        applyTheme(theme);
        set({ theme });
      },
      setSound: (sound) => set({ sound }),
      setHaptics: (haptics) => set({ haptics }),
    }),
    {
      name: 'settings',
      version: 1,
      storage: createJSONStorage(() => syncStorage),
      partialize: ({ theme, sound, haptics }) => ({ theme, sound, haptics }),
      onRehydrateStorage: () => (state) => applyTheme(state?.theme ?? 'system'),
    },
  ),
);

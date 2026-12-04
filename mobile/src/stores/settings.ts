import Storage from 'expo-sqlite/kv-store';
import { Appearance } from 'react-native';
import { create } from 'zustand';
import { createJSONStorage, persist, type StateStorage } from 'zustand/middleware';

export type ThemePreference = 'system' | 'light' | 'dark';

interface SettingsState {
  theme: ThemePreference;
  setTheme: (theme: ThemePreference) => void;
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
      setTheme: (theme) => {
        applyTheme(theme);
        set({ theme });
      },
    }),
    {
      name: 'settings',
      version: 1,
      storage: createJSONStorage(() => syncStorage),
      partialize: (s) => ({ theme: s.theme }),
      onRehydrateStorage: () => (state) => applyTheme(state?.theme ?? 'system'),
    },
  ),
);

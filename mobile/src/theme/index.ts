import { DarkTheme, DefaultTheme, type Theme as NavigationTheme } from 'expo-router';
import { useColorScheme } from 'react-native';
import { PALETTES, type ColorScheme, type Palette } from '@hangman/shared';

export { DURATION, FONTS, RADIUS, SPACE } from '@hangman/shared';

/** Font family names registered natively by the expo-font plugin (app.config.ts). */
export const FONT = {
  /** Headings, numbers, the word display. Single weight. */
  display: 'Bebas Neue',
  /** Everything else; pick the face with `fontWeight` (400/500/600/700). */
  body: 'Inter',
} as const;

export interface AppTheme {
  scheme: ColorScheme;
  colors: Palette;
}

/**
 * Current theme. Follows the system unless the user picked Light/Dark in Settings
 * (applied app-wide through `Appearance.setColorScheme`, see stores/settings.ts).
 */
export function useAppTheme(): AppTheme {
  const scheme: ColorScheme = useColorScheme() === 'light' ? 'light' : 'dark';
  return { scheme, colors: PALETTES[scheme] };
}

/** React Navigation theme built from our palette, so native screens and transitions match. */
export function navigationTheme({ scheme, colors }: AppTheme): NavigationTheme {
  const base = scheme === 'dark' ? DarkTheme : DefaultTheme;
  return {
    ...base,
    colors: {
      ...base.colors,
      primary: colors.accent,
      background: colors.bg,
      card: colors.surface,
      text: colors.text,
      border: colors.border,
      notification: colors.accent,
    },
  };
}

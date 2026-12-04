/**
 * Design tokens for native clients. The web's source of truth is Frontend/src/styles/_tokens.scss
 * (CSS custom properties); shared/test/tokens.test.ts fails if the two palettes drift apart.
 * Keys are the CSS property names in camelCase (`--surface-raised` → `surfaceRaised`).
 */

export type ColorScheme = 'dark' | 'light';

export interface Palette {
  bg: string;
  bgGlow: string;
  surface: string;
  surfaceRaised: string;
  surfaceSunken: string;
  border: string;
  borderStrong: string;
  text: string;
  textMuted: string;
  textFaint: string;
  accent: string;
  accentStrong: string;
  accentSoft: string;
  onAccent: string;
  success: string;
  successSoft: string;
  danger: string;
  dangerSoft: string;
  info: string;
  overlay: string;
}

export const PALETTES: Readonly<Record<ColorScheme, Readonly<Palette>>> = {
  dark: {
    bg: '#0d0d10',
    bgGlow: 'rgba(236, 131, 0, 0.14)',
    surface: '#17171c',
    surfaceRaised: '#1f1f26',
    surfaceSunken: '#121216',
    border: 'rgba(255, 255, 255, 0.09)',
    borderStrong: 'rgba(255, 255, 255, 0.18)',
    text: '#f5f2ec',
    textMuted: '#a29e96',
    textFaint: '#6f6c66',
    accent: '#f29216',
    accentStrong: '#ffa940',
    accentSoft: 'rgba(242, 146, 22, 0.14)',
    onAccent: '#1a1000',
    success: '#3ecf8e',
    successSoft: 'rgba(62, 207, 142, 0.16)',
    danger: '#ff5c5c',
    dangerSoft: 'rgba(255, 92, 92, 0.15)',
    info: '#5aa9ff',
    overlay: 'rgba(6, 6, 8, 0.7)',
  },
  light: {
    bg: '#fbf6ee',
    bgGlow: 'rgba(236, 131, 0, 0.16)',
    surface: '#ffffff',
    surfaceRaised: '#ffffff',
    surfaceSunken: '#f3ece0',
    border: 'rgba(40, 25, 0, 0.1)',
    borderStrong: 'rgba(40, 25, 0, 0.22)',
    text: '#1d1a15',
    textMuted: '#6a6358',
    textFaint: '#9a9284',
    accent: '#d46f00',
    accentStrong: '#b85f00',
    accentSoft: 'rgba(212, 111, 0, 0.12)',
    onAccent: '#ffffff',
    success: '#11925a',
    successSoft: 'rgba(17, 146, 90, 0.13)',
    danger: '#d6342f',
    dangerSoft: 'rgba(214, 52, 47, 0.12)',
    info: '#1f6fd1',
    overlay: 'rgba(40, 25, 0, 0.45)',
  },
};

/** Density-independent pixels (the web's rem values × 16). */
export const SPACE = { 1: 4, 2: 8, 3: 12, 4: 16, 5: 24, 6: 32, 7: 48 } as const;

export const RADIUS = { sm: 8, md: 14, lg: 22, pill: 999 } as const;

/** Milliseconds. */
export const DURATION = { fast: 150, base: 280 } as const;

/** Font family names as loaded by the apps (Google Fonts). */
export const FONTS = { display: 'Bebas Neue', body: 'Inter' } as const;

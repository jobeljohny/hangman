/** Mirrors the server defaults; the server's `GameView` is always authoritative. */
export const DEFAULT_LIVES = 6;
export const DEFAULT_ROUND_SECONDS = 60;

/** Virtual keyboard layout. The number row is only shown for titles that contain digits. */
export const KEYBOARD_ROWS = {
  digits: ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'],
  letters: [
    ['q', 'w', 'e', 'r', 't', 'y', 'u', 'i', 'o', 'p'],
    ['a', 's', 'd', 'f', 'g', 'h', 'j', 'k', 'l'],
    ['z', 'x', 'c', 'v', 'b', 'n', 'm'],
  ],
} as const;

/** A single guessable character. */
export const GUESSABLE_KEY = /^[a-z0-9]$/;

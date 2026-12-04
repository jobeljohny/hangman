/**
 * Game rules. The Worker enforces them; clients use them for defaults before the first `GameView`
 * arrives (the server's `GameView.maxLives` / `roundSeconds` are always authoritative).
 */
export const MAX_LIVES = 6;
export const ROUND_SECONDS = 60;

/** A single guessable character. */
export const GUESSABLE_KEY = /^[a-z0-9]$/;

/** On-screen keyboard layout. The number row is only shown for titles that contain digits. */
export const KEYBOARD_ROWS = {
  digits: ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'],
  letters: [
    ['q', 'w', 'e', 'r', 't', 'y', 'u', 'i', 'o', 'p'],
    ['a', 's', 'd', 'f', 'g', 'h', 'j', 'k', 'l'],
    ['z', 'x', 'c', 'v', 'b', 'n', 'm'],
  ],
} as const;

import type { IconName } from './icons';

/**
 * "How to play" copy for the web page and the app screen. Where the platforms differ (keyboard vs
 * keypad, browser vs app), `app` overrides the default text; `only` limits an entry to one platform.
 * Keep it short and a little cheeky: nobody reads a manual for hangman.
 */
export type Platform = 'web' | 'app';

export const HOW_TO_TAGLINE = 'Guess the movie before the little guy runs out of luck.';

/** One frame of the looping demo round at the top of the page. */
export interface DemoFrame {
  /** Masked title in the server's format (`_` hidden, `/` between words). */
  readonly template: string;
  readonly wrong: number;
  /** The key just pressed, if any. */
  readonly guess?: string;
  /** Whether that guess was right. */
  readonly hit?: boolean;
  readonly caption: string;
}

export const DEMO_CLUE = '1997 · Drama · Romance';

/** A scripted round of "Titanic". Each frame shows for `DEMO_FRAME_MS`, the last one a bit longer. */
export const DEMO_FRAMES: readonly DemoFrame[] = [
  { template: '_______', wrong: 0, caption: 'A movie is hiding behind these blanks.' },
  { template: '_______', wrong: 1, guess: 'e', hit: false, caption: 'E? Usually a safe bet. Not today.' },
  { template: 't_t____', wrong: 1, guess: 't', hit: true, caption: 'T! Two for the price of one.' },
  { template: 't_t____', wrong: 2, guess: 'z', hit: false, caption: 'Z? Bold. Wrong, but bold.' },
  { template: 'tit__i_', wrong: 2, guess: 'i', hit: true, caption: '1997, drama, romance… ring a bell?' },
  { template: 'titanic', wrong: 2, guess: 'a', hit: true, caption: "Titanic! Spoiler: The ship sinks." },
];
export const DEMO_FRAME_MS = 1800;
/** How long the solved frame stays up before the demo restarts. */
export const DEMO_HOLD_MS = 3200;
/** Frame shown when motion is reduced. */
export const DEMO_STATIC_FRAME = 4;

export interface InstructionStep {
  readonly icon: IconName;
  readonly title: string;
  readonly text: string;
  /** App wording, when it differs. */
  readonly app?: string;
  /** The one-liner underneath. */
  readonly quip: string;
}

export const INSTRUCTION_STEPS: readonly InstructionStep[] = [
  {
    icon: 'Keyboard',
    title: 'Pick a letter',
    text: 'Type it or tap it. Right letters fill the blanks, wrong ones add a limb.',
    app: 'Tap it on the keypad. Right letters fill the blanks, wrong ones add a limb.',
    quip: "Repeats are free. We're not monsters.",
  },
  {
    icon: 'Heart',
    title: 'Six strikes',
    text: 'Six wrong guesses and the stick figure is complete. So is your run.',
    quip: 'He had a good run. You didn\'t ',
  },
  {
    icon: 'Clock',
    title: '60 seconds',
    text: 'Every round is on the clock. Faster solves score more points.',
    quip: 'No pressure. (Some pressure.)',
  },
  {
    icon: 'Zap',
    title: 'Keep the streak',
    text: 'Solve it and the next round starts, worth even more. How far can you go?',
    quip: 'One more round. Famous last words.',
  },
];

export interface Perk {
  readonly icon: IconName;
  readonly label: string;
}

export const PERKS_TITLE = 'Sign in for bragging rights';
export const PERKS: readonly Perk[] = [
  { icon: 'Crown', label: 'Global leaderboard' },
  { icon: 'ChartNoAxesColumn', label: 'Stats & titles' },
  { icon: 'Trophy', label: 'Achievements' },
];

export interface FaqItem {
  readonly q: string;
  readonly a: string;
  /** App wording, when it differs. */
  readonly app?: string;
  readonly only?: Platform;
  /** Also shown in the web homepage's short FAQ. */
  readonly home?: true;
}

export const FAQ: readonly FaqItem[] = [
  {
    q: 'Is Hangman Online free?',
    a: 'Yes. Free, nothing to download, no account needed. Open it and start guessing.',
    app: 'Yes. Free, no ads, and no account needed to start guessing.',
    home: true,
  },
  {
    q: 'What am I guessing?',
    a: 'Movie titles, picked at random from thousands of films, from all-time classics to recent releases.',
    home: true,
  },
  {
    q: 'Do I need an account?',
    a: "Nope. Guests can play straight away. Sign in with Google to save your runs, join the leaderboard and track your stats. Won a round as a guest? Sign in shortly after and it's credited to you.",
    app: "Nope, but guest games aren't saved. Sign in with Google to save your runs, join the leaderboard and track your stats. Same account on the app and the website.",
    home: true,
  },
  {
    q: 'How is the score calculated?',
    a: 'Every solved title earns points. Later rounds are worth the most, and you get extra for lives left and for solving quickly, so long streaks of clean, quick guesses win.',
  },
  {
    q: 'Can I play on my phone?',
    a: 'Yes. Phones get an on-screen keyboard automatically. On a computer, just type, or switch the on-screen keys on.',
    only: 'web',
  },
  {
    q: 'Can I play with friends?',
    a: 'Yes. Open a Duel, share the room code and race up to four friends to solve the same movie titles.',
    only: 'web',
    home: true,
  },
];

/** Steps with the wording for `platform`. */
export const instructionSteps = (platform: Platform): InstructionStep[] =>
  INSTRUCTION_STEPS.map((s) => (platform === 'app' && s.app ? { ...s, text: s.app } : s));

/** FAQ entries for `platform`, with its wording. */
export const faqFor = (platform: Platform): FaqItem[] =>
  FAQ.filter((f) => !f.only || f.only === platform).map((f) => (platform === 'app' && f.app ? { ...f, a: f.app } : f));

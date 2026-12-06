import type { IconName } from './icons';

/**
 * "How to play" copy for the web page and the app screen. Where the platforms differ (keyboard vs
 * keypad, browser vs app), `app` overrides the default text; `only` limits an entry to one platform.
 */
export type Platform = 'web' | 'app';

export interface InstructionRule {
  readonly icon: IconName;
  readonly title: string;
  readonly text: string;
  /** App wording, when it differs. */
  readonly app?: string;
}

export interface FaqItem {
  readonly q: string;
  readonly a: string;
  /** App wording, when it differs. */
  readonly app?: string;
  readonly only?: Platform;
}

export const INSTRUCTIONS_INTRO =
  'A random movie title is hidden behind blanks. Guess it letter by letter before the gallows is complete or the clock runs out.';

export const INSTRUCTION_RULES: readonly InstructionRule[] = [
  {
    icon: 'Keyboard',
    title: 'Guess letters',
    text: 'Press a key on your keyboard (or tap the on-screen keys). Correct letters appear in the title, wrong ones cost a life. Repeating a letter never costs you.',
    app: 'Tap a letter on the keypad. Correct letters appear in the title, wrong ones cost a life. Repeating a letter never costs you.',
  },
  {
    icon: 'Heart',
    title: 'Six lives',
    text: 'Each wrong guess draws another part of the stick figure. Run out of lives and the game is over.',
  },
  {
    icon: 'Clapperboard',
    title: 'Use the clue',
    text: "Under the blanks you'll see the movie's release year and up to two genres. Use them to narrow it down.",
  },
  {
    icon: 'Clock',
    title: 'Beat the clock',
    text: 'Every round gives you 60 seconds. Faster solves and later rounds are worth more points.',
  },
  {
    icon: 'Zap',
    title: 'Keep the streak',
    text: 'Solving a title takes you to the next round. How many can you chain before you slip?',
  },
  {
    icon: 'Crown',
    title: 'Climb the leaderboard',
    text: 'Sign in with Google to save your runs. Your highscore and peak round compete with players worldwide.',
  },
  {
    icon: 'ChartNoAxesColumn',
    title: 'Track your stats',
    text: 'Games played, win rate, streaks and global rank are all on your stats page.',
    app: 'Games played, win rate, streaks, titles and achievements are all on the Stats tab.',
  },
];

export const FAQ: readonly FaqItem[] = [
  {
    q: 'Is Hangman Online free to play?',
    a: 'Yes. Hangman Online is completely free and runs in your browser. There is nothing to download and you can start a game without creating an account.',
    app: 'Yes. Hangman Online is completely free, with no ads, and you can start a game without creating an account.',
  },
  {
    q: 'What words do I have to guess?',
    a: 'Every puzzle is a movie title, picked at random from a catalogue of thousands of films, from all-time classics to recent releases.',
  },
  {
    q: 'Do I need an account?',
    a: 'No. Guests can play straight away. Sign in with Google to save your runs, appear on the global leaderboard and track your stats. If you win a round as a guest and sign in shortly after, that run is credited to your new account.',
    app: 'No. Guests can play straight away, but guest games are not saved. Sign in with Google to save your runs, appear on the global leaderboard and track your stats. Your account is the same on the app and the website.',
  },
  {
    q: 'How is the score calculated?',
    a: 'Each solved title earns points. Solving faster and reaching later rounds are worth more, so the best scores come from long streaks of quick guesses.',
  },
  {
    q: 'Can I play on my phone?',
    a: 'Yes. On phones and tablets an on-screen keyboard appears automatically. On a computer you can type with your physical keyboard or switch the on-screen keys on.',
    only: 'web',
  },
];

/** Rules with the wording for `platform`. */
export const instructionRules = (platform: Platform): InstructionRule[] =>
  INSTRUCTION_RULES.map((r) => (platform === 'app' && r.app ? { ...r, text: r.app } : r));

/** FAQ entries for `platform`, with its wording. */
export const faqFor = (platform: Platform): FaqItem[] =>
  FAQ.filter((f) => !f.only || f.only === platform).map((f) => (platform === 'app' && f.app ? { ...f, a: f.app } : f));

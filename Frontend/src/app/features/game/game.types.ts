export type FeedbackKind = 'correct' | 'wrong' | 'repeat-correct' | 'repeat-wrong';

/** Result of the player's latest guess, shown in the feedback line and as a flash on the word. */
export interface GuessFeedback {
  readonly kind: FeedbackKind;
  readonly key: string;
}

/** What the session service tells the page about; the page decides how to present it. */
export type GameEvent =
  | { type: 'feedback'; feedback: GuessFeedback }
  | { type: 'round-over'; won: boolean }
  | { type: 'username-required' }
  | { type: 'abort'; reason: 'session-replaced' | 'error' };

export type ResultAction = 'next' | 'retry' | 'home';

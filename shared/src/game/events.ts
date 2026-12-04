export type FeedbackKind = 'correct' | 'wrong' | 'repeat-correct' | 'repeat-wrong';

/** Result of the player's latest guess, shown in the feedback line and as a flash on the word. */
export interface GuessFeedback {
  readonly kind: FeedbackKind;
  readonly key: string;
}

/** What a game session tells the screen about; the screen decides how to present it. */
export type GameEvent =
  | { type: 'feedback'; feedback: GuessFeedback }
  | { type: 'round-over'; won: boolean }
  | { type: 'username-required' }
  /** Achievement ids unlocked by the latest response (signed-in runs only). */
  | { type: 'achievements'; ids: string[] }
  | { type: 'abort'; reason: 'session-replaced' | 'error' };

export type ResultAction = 'next' | 'retry' | 'home';

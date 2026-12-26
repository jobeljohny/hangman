/**
 * What the end-of-run panel says about a lost round: how close the player got, and how the run
 * compares with their best. Pure display helpers over data the apps already hold (the final
 * `GameView` and the stats they fetched when the run started), so they cost no extra request.
 */

/** One character of the answer on the loss panel. */
export interface AnswerLetter {
  ch: string;
  /** Guessed during the round (spaces count as found: there's nothing to miss). */
  found: boolean;
}

/**
 * The answer split into characters, each marked found or missed. `template` is the round's final
 * masked title ('_' unguessed, '/' for a space), which lines up with the answer character by character.
 */
export function answerLetters(answer: string, template: string): AnswerLetter[] {
  return [...answer].map((ch, i) => ({ ch, found: ch === ' ' || (template[i] !== undefined && template[i] !== '_') }));
}

/** How many different letters were still to find (a letter missed twice in the title counts once). */
export function lettersMissing(letters: readonly AnswerLetter[]): number {
  return new Set(letters.filter((l) => !l.found).map((l) => l.ch.toLowerCase())).size;
}

/** "Just one letter away", "Only 3 letters away", "6 letters to go"; '' when nothing was missing. */
export function lettersMissingText(missing: number): string {
  if (missing <= 0) return '';
  if (missing === 1) return 'Just one letter away';
  if (missing <= 3) return `Only ${missing} letters away`;
  return `${missing} letters to go`;
}

/** The loss panel's heading: "so close" only when it was. */
export function lossHeadline(missing: number): string {
  return missing <= 2 ? 'Oof, so close! 💀' : 'Not this time 💀';
}

/**
 * The player's best score when the run started (or was resumed), and the run's own score at that
 * moment. A resumed run may already hold the best, so the second number is needed to tell.
 */
export interface BestAtRunStart {
  highscore: number;
  runScore: number;
}

export type RunVsBest = { kind: 'new-best' } | { kind: 'tied'; best: number } | { kind: 'short'; best: number; by: number };

/**
 * How a finished run's `score` compares with the best before it. Null when there's nothing worth
 * saying: no snapshot, a run that scored nothing, or no earlier best to beat (the first scoring run).
 */
export function runVsBest(score: number, start: BestAtRunStart | null): RunVsBest | null {
  if (!start || score <= 0 || start.highscore <= 0) return null;
  // Resumed after this run had already reached the stored best: the earlier best is beaten.
  if (start.runScore > 0 && start.highscore <= start.runScore) return { kind: 'new-best' };
  if (score > start.highscore) return { kind: 'new-best' };
  if (score === start.highscore) return { kind: 'tied', best: start.highscore };
  return { kind: 'short', best: start.highscore, by: start.highscore - score };
}

/** A piece of the line; `num` pieces are the numbers, which the apps highlight. */
export interface RunVsBestPart {
  text: string;
  num?: boolean;
}

const num = (n: number): RunVsBestPart => ({ text: n.toLocaleString('en-US'), num: true });

/** The line in pieces, e.g. [120] " points short of your best of " [1,450]. */
export function runVsBestParts(r: RunVsBest): RunVsBestPart[] {
  switch (r.kind) {
    case 'new-best':
      return [{ text: 'New personal best! 🏆' }];
    case 'tied':
      return [{ text: 'You matched your best of ' }, num(r.best)];
    case 'short':
      return [num(r.by), { text: ' points short of your best of ' }, num(r.best)];
  }
}

/** The line as plain text (for screen readers). */
export function runVsBestText(r: RunVsBest): string {
  return runVsBestParts(r)
    .map((p) => p.text)
    .join('');
}

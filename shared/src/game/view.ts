import type { GameRef, GameView } from '../api/types';

/**
 * Pure helpers over the server's `GameView`. Nothing here decides the outcome of a guess; the
 * Worker does. These only derive display values and track which run the next request refers to.
 */

/** Guessed keys that are in the title. */
export function correctKeys(view: Pick<GameView, 'guessedKeys' | 'wrongKeys'>): string[] {
  const wrong = new Set(view.wrongKeys);
  return view.guessedKeys.filter((k) => !wrong.has(k));
}

/**
 * The movie clue as one display line, e.g. "1999 · Action, Science Fiction". Either part may be
 * missing; returns '' when the movie has no clue (older catalogue rows, older servers).
 */
export function clueText(view: Pick<GameView, 'year' | 'genres'>): string {
  return [view.year ? String(view.year) : '', (view.genres ?? []).join(', ')].filter(Boolean).join(' · ');
}

/** Points earned by the round that `next` just won (0 unless `next.status` is `round_won`). */
export function roundPoints(previousScore: number, next: Pick<GameView, 'status' | 'score'>): number {
  return next.status === 'round_won' ? next.score - previousScore : 0;
}

/**
 * Run identity after applying a response:
 *  - a `sessionId` marks a saved (signed-in) run;
 *  - a `stateToken` marks a guest run and replaces any session (guest runs stay guest runs);
 *  - a lost guest run's token is dropped, since it can't be continued.
 */
export function nextRunRef(previous: GameRef, view: GameView): GameRef {
  let { sessionId, stateToken } = previous;
  if (view.sessionId) sessionId = view.sessionId;
  if (view.stateToken) {
    stateToken = view.stateToken;
    sessionId = undefined;
  }
  if (view.status === 'lost') stateToken = undefined;
  return { sessionId, stateToken };
}

/** The body fields identifying the run in the next request (a session wins over a token). */
export function requestRef(ref: GameRef): GameRef {
  return ref.sessionId ? { sessionId: ref.sessionId } : { stateToken: ref.stateToken };
}

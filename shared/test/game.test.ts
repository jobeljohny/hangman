import { describe, expect, it } from 'vitest';
import type { GameView } from '../src';
import {
  answerLetters,
  clueText,
  correctKeys,
  lettersMissing,
  lettersMissingText,
  lossHeadline,
  nextRunRef,
  requestRef,
  roundPoints,
  runVsBest,
  runVsBestParts,
  runVsBestText,
  usernameProblem,
} from '../src';

const view = (patch: Partial<GameView> = {}): GameView => ({
  round: 1,
  score: 0,
  lives: 6,
  maxLives: 6,
  template: '_____',
  revealedKey: 'a',
  guessedKeys: [],
  wrongKeys: [],
  hasDigit: false,
  status: 'active',
  roundsWon: 0,
  timeLeft: 60,
  roundSeconds: 60,
  ...patch,
});

describe('view helpers', () => {
  it('formats the movie clue, tolerating missing parts', () => {
    expect(clueText(view({ year: 1999, genres: ['Action', 'Science Fiction'] }))).toBe('1999 · Action, Science Fiction');
    expect(clueText(view({ year: 1999 }))).toBe('1999');
    expect(clueText(view({ genres: ['Drama'] }))).toBe('Drama');
    expect(clueText(view())).toBe('');
  });

  it('derives correct keys', () => {
    expect(correctKeys({ guessedKeys: ['a', 'x', 'b'], wrongKeys: ['x'] })).toEqual(['a', 'b']);
  });

  it('counts round points only for a won round', () => {
    expect(roundPoints(10, view({ status: 'round_won', score: 35 }))).toBe(25);
    expect(roundPoints(10, view({ status: 'active', score: 35 }))).toBe(0);
  });
});

describe('run identity', () => {
  it('tracks a saved run by session', () => {
    const ref = nextRunRef({}, view({ sessionId: 's1' }));
    expect(ref).toEqual({ sessionId: 's1', stateToken: undefined });
    expect(requestRef(ref)).toEqual({ sessionId: 's1' });
    // keeps the session on later responses that don't repeat it, including a loss
    expect(nextRunRef(ref, view({ status: 'lost' }))).toEqual({ sessionId: 's1', stateToken: undefined });
  });

  it('chains a guest token and drops it when the run is lost', () => {
    let ref = nextRunRef({}, view({ stateToken: 't1' }));
    ref = nextRunRef(ref, view({ stateToken: 't2' }));
    expect(requestRef(ref)).toEqual({ stateToken: 't2' });
    expect(nextRunRef(ref, view({ status: 'lost' }))).toEqual({ sessionId: undefined, stateToken: undefined });
  });

  it('lets a guest token replace a session', () => {
    expect(nextRunRef({ sessionId: 's1' }, view({ stateToken: 't1' }))).toEqual({ sessionId: undefined, stateToken: 't1' });
  });
});

describe('usernameProblem', () => {
  it.each([
    ['ok_name1', null],
    ['ab', 'INVALID_FORMAT'],
    ['a'.repeat(21), 'INVALID_FORMAT'],
    ['has space', 'INVALID_FORMAT'],
    [42, 'INVALID_FORMAT'],
    ['Admin', 'RESERVED'],
  ])('%s → %s', (input, expected) => {
    expect(usernameProblem(input)).toBe(expected);
  });
});

describe('loss panel helpers', () => {
  it('marks the letters found and missed, counting a missed letter once', () => {
    const letters = answerLetters('the matrix', 't_e/_at_i_');
    expect(letters.filter((l) => !l.found).map((l) => l.ch)).toEqual(['h', 'm', 'r', 'x']);
    expect(letters[3]).toEqual({ ch: ' ', found: true });
    expect(lettersMissing(answerLetters('aaa b', '___/b'))).toBe(1);
    expect(lettersMissingText(1)).toBe('Just one letter away');
    expect(lettersMissingText(3)).toBe('Only 3 letters away');
    expect(lettersMissingText(6)).toBe('6 letters to go');
    expect(lettersMissingText(0)).toBe('');
    expect(lossHeadline(2)).toBe('Oof, so close! 💀');
    expect(lossHeadline(3)).toBe('Not this time 💀');
  });

  it('compares the run with the best before it', () => {
    expect(runVsBest(500, { highscore: 400, runScore: 0 })).toEqual({ kind: 'new-best' });
    expect(runVsBest(400, { highscore: 400, runScore: 0 })).toEqual({ kind: 'tied', best: 400 });
    expect(runVsBest(280, { highscore: 400, runScore: 0 })).toEqual({ kind: 'short', best: 400, by: 120 });
    // Resumed after the run had already set the stored best.
    expect(runVsBest(300, { highscore: 300, runScore: 300 })).toEqual({ kind: 'new-best' });
    // Nothing to say: no snapshot, no score, or no earlier best.
    expect(runVsBest(100, null)).toBeNull();
    expect(runVsBest(0, { highscore: 400, runScore: 0 })).toBeNull();
    expect(runVsBest(100, { highscore: 0, runScore: 0 })).toBeNull();
    expect(runVsBestText({ kind: 'short', best: 1450, by: 120 })).toBe('120 points short of your best of 1,450');
    expect(runVsBestParts({ kind: 'tied', best: 91 })).toEqual([
      { text: 'You matched your best of ' },
      { text: '91', num: true },
    ]);
  });
});

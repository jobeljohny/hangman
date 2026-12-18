import { duelRoundScore } from '@hangman/shared';
import { describe, expect, it } from 'vitest';
import { scoreRound } from '../src/game-logic';

describe('duelRoundScore', () => {
  it('equals a solo round 1 for every lives / time combination', () => {
    for (let lives = 1; lives <= 6; lives++) {
      for (let t = 0; t <= 60; t++) expect(duelRoundScore(lives, t)).toBe(scoreRound(1, t, lives));
    }
  });
});

describe('scoreRound', () => {
  it('matches the worked examples', () => {
    expect(scoreRound(1, 60, 6)).toBe(34);
    expect(scoreRound(10, 34, 5)).toBe(284); // 100 + 150 + 34
    expect(scoreRound(10, 34, 1)).toBe(164); // 100 + 30 + 34
    expect(scoreRound(10, 0, 1)).toBe(130); // base + 1 life only
    expect(scoreRound(20, 60, 6)).toBe(680);
    expect(scoreRound(30, 60, 6)).toBe(1020);
    expect(scoreRound(31, 60, 6)).toBe(1020); // capped at round 30
    expect(scoreRound(500, 34, 5)).toBe(scoreRound(30, 34, 5));
  });

  it('ranks lives > round > time', () => {
    for (const r of [1, 5, 10, 25]) {
      const base = scoreRound(r, 0, 0);
      const time = scoreRound(r, 60, 0) - base;
      const lives = scoreRound(r, 0, 6) - base;
      expect(lives).toBeGreaterThan(base);
      expect(base).toBeGreaterThan(time);
    }
  });

  it('rewards later rounds, more time and more lives', () => {
    expect(scoreRound(11, 30, 3)).toBeGreaterThan(scoreRound(10, 30, 3));
    expect(scoreRound(10, 31, 3)).toBeGreaterThanOrEqual(scoreRound(10, 30, 3));
    expect(scoreRound(10, 30, 4)).toBeGreaterThan(scoreRound(10, 30, 3));
  });
});

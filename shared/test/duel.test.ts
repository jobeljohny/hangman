import { describe, expect, it } from 'vitest';
import {
  API_ROUTES,
  ROOM_CODE_ALPHABET,
  ROOM_CODE_LENGTH,
  duelPath,
  duelResult,
  duelRoundScore,
  duelShareUrl,
  duelSocketUrl,
  isDuelRounds,
  isRoomCode,
  normalizeRoomCode,
  randomRoomCode,
  rankChange,
  rankStandings,
  ranksOf,
  type DuelScoreEntry,
} from '../src';

const e = (uid: string, score: number, left = false): DuelScoreEntry => ({ uid, score, left });

describe('room codes', () => {
  it('uses an alphabet without look-alikes', () => {
    expect(ROOM_CODE_ALPHABET).not.toMatch(/[01IO]/);
    expect(new Set(ROOM_CODE_ALPHABET).size).toBe(ROOM_CODE_ALPHABET.length);
  });

  it('validates codes', () => {
    expect(isRoomCode('ABC234')).toBe(true);
    expect(isRoomCode('abc234')).toBe(false);
    expect(isRoomCode('ABC23')).toBe(false);
    expect(isRoomCode('ABC2340')).toBe(false);
    expect(isRoomCode('ABCO23')).toBe(false); // O is not in the alphabet
    expect(isRoomCode(123456)).toBe(false);
  });

  it('normalises typed and pasted input', () => {
    expect(normalizeRoomCode(' abc 234 ')).toBe('ABC234');
    expect(normalizeRoomCode('abc-234')).toBe('ABC234');
    expect(normalizeRoomCode('https://hangmanonline.in/duel/abc234')).toBe('ABC234');
    expect(normalizeRoomCode('https://hangmanonline.in/duel/ABC234?x=1#y')).toBe('ABC234');
    expect(normalizeRoomCode('hangmanonline://duel/ABC234')).toBe('ABC234');
    expect(normalizeRoomCode('ABC10O')).toBeNull();
    expect(normalizeRoomCode('')).toBeNull();
  });

  it('generates valid codes from the random source', () => {
    let i = 0;
    const code = randomRoomCode(() => i++ % ROOM_CODE_ALPHABET.length);
    expect(code).toBe(ROOM_CODE_ALPHABET.slice(0, ROOM_CODE_LENGTH));
    for (let n = 0; n < 200; n++) expect(isRoomCode(randomRoomCode())).toBe(true);
  });

  it('builds paths, share links and socket URLs', () => {
    expect(duelPath('ABC234')).toBe('/duel/ABC234');
    expect(duelShareUrl('https://hangmanonline.in/', 'ABC234')).toBe('https://hangmanonline.in/duel/ABC234');
    expect(duelSocketUrl('https://hangmanonline.in/api', 'ABC234', 't k')).toBe(
      `wss://hangmanonline.in/api/${API_ROUTES.duels}/ABC234/ws?ticket=t%20k`,
    );
    expect(duelSocketUrl('http://localhost:8787/api/', 'ABC234', 't')).toBe(
      'ws://localhost:8787/api/duels/ABC234/ws?ticket=t',
    );
  });

  it('accepts only 3 or 5 rounds', () => {
    expect(isDuelRounds(3)).toBe(true);
    expect(isDuelRounds(5)).toBe(true);
    expect(isDuelRounds(10)).toBe(false);
    expect(isDuelRounds('3')).toBe(false);
  });
});

describe('duelRoundScore', () => {
  it('weighs only lives and time left', () => {
    expect(duelRoundScore(6, 60)).toBe(29); // max
    expect(duelRoundScore(5, 30)).toBe(23); // 22.5 rounds up
    expect(duelRoundScore(1, 0)).toBe(12); // 11.5 rounds up
    expect(duelRoundScore(3, 45)).toBe(22); // 10 + 4.5 + 7.5
    expect(duelRoundScore(6, 0)).toBe(19);
  });

  it('grows with both lives and time left', () => {
    for (let lives = 1; lives <= 6; lives++) {
      for (let t = 0; t < 60; t++) {
        expect(duelRoundScore(lives, t + 1)).toBeGreaterThanOrEqual(duelRoundScore(lives, t));
        if (lives < 6) expect(duelRoundScore(lives + 1, t)).toBeGreaterThanOrEqual(duelRoundScore(lives, t));
      }
    }
  });
});

describe('rankStandings', () => {
  it('sorts by score with competition ranking and stable ties', () => {
    const s = rankStandings([e('a', 20), e('b', 50), e('c', 20), e('d', 10)]);
    expect(s.map((x) => [x.uid, x.rank])).toEqual([
      ['b', 1],
      ['a', 2],
      ['c', 2],
      ['d', 4],
    ]);
    expect(s.every((x) => x.prevRank === null)).toBe(true);
  });

  it('ranks players who left after everyone still playing', () => {
    const s = rankStandings([e('a', 90, true), e('b', 10), e('c', 30, true), e('d', 10)]);
    expect(s.map((x) => [x.uid, x.rank, x.left])).toEqual([
      ['b', 1, false],
      ['d', 1, false],
      ['a', 3, true],
      ['c', 4, true],
    ]);
  });

  it('carries previous ranks for the rank-change animation', () => {
    const first = rankStandings([e('a', 30), e('b', 20), e('c', 10)]);
    const second = rankStandings([e('a', 30), e('b', 50), e('c', 40)], ranksOf(first));
    expect(second.map((x) => [x.uid, x.rank, x.prevRank, rankChange(x)])).toEqual([
      ['b', 1, 2, 1],
      ['c', 2, 3, 1],
      ['a', 3, 1, -2],
    ]);
    expect(rankChange({ rank: 1, prevRank: null })).toBe(0);
  });
});

describe('duelResult', () => {
  it('has a sole winner', () => {
    const r = duelResult(rankStandings([e('a', 30), e('b', 50)]));
    expect(r).toMatchObject({ winnerUid: 'b', shared: false });
    expect(r.standings).toHaveLength(2);
  });

  it('treats a tie for first as a shared win with no winner', () => {
    expect(duelResult(rankStandings([e('a', 50), e('b', 50), e('c', 10)]))).toMatchObject({
      winnerUid: null,
      shared: true,
    });
  });

  it('never lets a player who left win', () => {
    expect(duelResult(rankStandings([e('a', 99, true), e('b', 5)]))).toMatchObject({ winnerUid: 'b', shared: false });
  });

  it('gives the win to the last player standing (forfeit)', () => {
    expect(duelResult(rankStandings([e('a', 40, true), e('b', 0)]))).toMatchObject({ winnerUid: 'b' });
  });

  it('has no winner when everyone left', () => {
    expect(duelResult(rankStandings([e('a', 40, true), e('b', 10, true)]))).toMatchObject({
      winnerUid: null,
      shared: false,
    });
  });
});

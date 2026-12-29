import type { AdminPlayer } from '@hangman/shared';
import { describeRun, pct, timeAgo } from './admin-format';

const NOW = 1_800_000_000_000;

const player = (over: Partial<AdminPlayer>): AdminPlayer => ({
  username: 'p',
  firstName: null,
  lastName: null,
  role: 'user',
  createdAt: NOW,
  lastPlayedAt: NOW,
  highscore: 0,
  gamesPlayed: 1,
  roundsWon: 0,
  currentStreak: 0,
  bestStreak: 0,
  achievements: 0,
  duelsPlayed: 0,
  duelsWon: 0,
  run: null,
  ...over,
});

describe('admin format', () => {
  it('timeAgo', () => {
    expect(timeAgo(null, NOW)).toBe('never');
    expect(timeAgo(NOW - 5_000, NOW)).toBe('just now');
    expect(timeAgo(NOW - 5 * 60_000, NOW)).toBe('5m ago');
    expect(timeAgo(NOW - 3 * 3_600_000, NOW)).toBe('3h ago');
    expect(timeAgo(NOW - 2 * 86_400_000, NOW)).toBe('2d ago');
    expect(timeAgo(NOW - 400 * 86_400_000, NOW)).toBe('1y ago');
  });

  it('describeRun tells live, abandoned and finished runs apart', () => {
    const run = { status: 'active' as const, round: 3, score: 40, lives: 4, title: 'jaws' };
    expect(describeRun(player({ run: null }), NOW)).toBeNull();
    expect(describeRun(player({ run, lastPlayedAt: NOW - 10_000 }), NOW)?.tone).toBe('live');
    expect(describeRun(player({ run, lastPlayedAt: NOW - 600_000 }), NOW)?.label).toBe('Left mid-round 3');
    expect(describeRun(player({ run: { ...run, status: 'lost' } }), NOW)?.label).toBe('Lost in R3 · 40 pts');
  });

  it('pct', () => {
    expect(pct(1, 3)).toBe(33);
    expect(pct(5, 0)).toBe(0);
  });
});

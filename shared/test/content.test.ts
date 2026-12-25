import { describe, expect, it } from 'vitest';
import { ACHIEVEMENTS, FAQ, ICON_NAMES, INSTRUCTION_RULES, faqFor, instructionRules, TIERS, TIPS, achievementById, achievementProgress, summarizeStats, tierClimb, tierFor, tierIndexFor, tierProgress } from '../src';

describe('achievements', () => {
  it('has unique ids', () => {
    const ids = ACHIEVEMENTS.map((a) => a.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('gives every counter entry a positive target', () => {
    for (const a of ACHIEVEMENTS) {
      if ('stat' in a) expect(a.target, a.id).toBeGreaterThan(0);
    }
  });

  it('meta_all needs every other achievement', () => {
    expect(achievementById('meta_all')?.target).toBe(ACHIEVEMENTS.length - 1);
  });

  it('looks up by id', () => {
    expect(achievementById('rounds_1')?.title).toBe('Opening Credits');
    expect(achievementById('nope')).toBeUndefined();
  });

  it('computes capped progress', () => {
    const c = { gamesPlayed: 3, roundsWon: 30, bestStreak: 0, highscore: 0, unlocked: 10 };
    expect(achievementProgress({ stat: 'gamesPlayed', target: 5 }, c)).toEqual({ value: 3, target: 5, ratio: 0.6 });
    expect(achievementProgress({ stat: 'roundsWon', target: 25 }, c)).toEqual({ value: 25, target: 25, ratio: 1 });
    expect(achievementProgress({ stat: 'count', target: 25 }, c)).toEqual({ value: 10, target: 25, ratio: 0.4 });
    expect(achievementProgress({}, c)).toBeNull();
  });
});

describe('tiers', () => {
  it('is sorted ascending and starts at 0', () => {
    expect(TIERS[0].min).toBe(0);
    for (let i = 1; i < TIERS.length; i++) expect(TIERS[i]!.min).toBeGreaterThan(TIERS[i - 1]!.min);
  });

  it('picks the highest reached tier', () => {
    expect(tierFor(0).name).toBe('Rookie');
    expect(tierFor(9).name).toBe('Rookie');
    expect(tierFor(10).name).toBe('Apprentice');
    expect(tierIndexFor(1_000_000)).toBe(TIERS.length - 1);
  });
});

describe('icons', () => {
  it('lists every icon used by content, and nothing else', () => {
    const used = new Set<string>([
      ...ACHIEVEMENTS.map((a) => a.icon),
      ...TIERS.map((t) => t.icon),
      ...INSTRUCTION_RULES.map((r) => r.icon),
    ]);
    expect([...used].sort()).toEqual([...ICON_NAMES].sort());
  });
});

describe('tips', () => {
  it('is non-empty', () => {
    expect(TIPS.length).toBeGreaterThan(0);
  });
});

describe('tierProgress', () => {
  it('measures progress to the next title', () => {
    expect(tierProgress(20)).toMatchObject({ tier: { name: 'Apprentice' }, next: { name: 'Regular' }, toNext: 10, ratio: 0.5 });
  });
  it('tops out at the last title', () => {
    expect(tierProgress(1_000_000)).toMatchObject({ next: null, toNext: 0, ratio: 1 });
  });
});

describe('tierClimb', () => {
  const legs = (from: number, to: number) => tierClimb(from, to).map((s) => [s.tier.name, s.from, s.to]);

  it('moves within one title', () => {
    expect(legs(12, 16)).toEqual([['Apprentice', 0.1, 0.3]]);
  });
  it('stays put without new wins', () => {
    expect(legs(20, 20)).toEqual([['Apprentice', 0.5, 0.5]]);
  });
  it('fills the bar, then carries on under each title passed', () => {
    expect(legs(8, 32)).toEqual([
      ['Rookie', 0.8, 1],
      ['Apprentice', 0, 1],
      ['Regular', 0, 2 / 45],
    ]);
  });
  it('ends on an empty bar when landing exactly on a title', () => {
    expect(legs(9, 10)).toEqual([
      ['Rookie', 0.9, 1],
      ['Apprentice', 0, 0],
    ]);
  });
  it('stops full at the top title', () => {
    expect(legs(99_999, 100_005)).toEqual([
      ['Mythic', 19_999 / 20_000, 1],
      ['Immortal', 1, 1],
    ]);
  });
});

describe('summarizeStats', () => {
  it('derives lost rounds, ratio and average', () => {
    expect(summarizeStats({ gamesPlayed: 34, roundsWon: 14 })).toEqual({
      roundsLost: 34,
      roundsPlayed: 48,
      wonRatio: 14 / 48,
      avgWinsPerGame: 0.4,
    });
  });
  it('handles a new player', () => {
    expect(summarizeStats({ gamesPlayed: 0, roundsWon: 0 })).toEqual({ roundsLost: 0, roundsPlayed: 0, wonRatio: 0, avgWinsPerGame: 0 });
  });
});

describe('instructions', () => {
  it('uses app wording where it differs', () => {
    expect(instructionRules('app')[0]!.text).toMatch(/^Tap a letter/);
    expect(instructionRules('web')[0]!.text).toMatch(/^Press a key/);
  });
  it('filters platform-only FAQ entries', () => {
    expect(faqFor('web')).toHaveLength(FAQ.length);
    expect(faqFor('app').some((f) => f.q === 'Can I play on my phone?')).toBe(false);
  });
});

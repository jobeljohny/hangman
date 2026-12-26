import type { IconName } from './icons';

export interface Tier {
  readonly name: string;
  /** Total rounds won needed to earn it. */
  readonly min: number;
  readonly icon: IconName;
  readonly joke: string;
}

/** Player titles, earned by total rounds won. Ordered by `min`, ascending. */
export const TIERS = [
  { name: 'Rookie', min: 0, icon: 'Ticket', joke: 'Still thinks Citizen Kane is a fruit.' },
  { name: 'Apprentice', min: 10, icon: 'Popcorn', joke: 'Here for the popcorn, staying for the plot.' },
  { name: 'Regular', min: 30, icon: 'Film', joke: 'The usher knows your name now.' },
  { name: 'Cinephile', min: 75, icon: 'Glasses', joke: 'Says "the book was better" unprompted.' },
  { name: 'Maestro', min: 150, icon: 'Clapperboard', joke: 'Yells "cut!" at home videos.' },
  { name: 'Buff', min: 300, icon: 'Video', joke: 'Has opinions about aspect ratios.' },
  { name: 'Critic', min: 500, icon: 'ScrollText', joke: 'Gave 3 stars to a masterpiece, just because.' },
  { name: 'Aficionado', min: 800, icon: 'Award', joke: 'Watches the credits. All of them.' },
  { name: 'Curator', min: 1200, icon: 'Landmark', joke: 'Your DVD shelf has its own insurance.' },
  { name: 'Auteur', min: 2000, icon: 'Megaphone', joke: 'Wears a scarf indoors. Artistic reasons.' },
  { name: 'Virtuoso', min: 3000, icon: 'WandSparkles', joke: 'Guesses the movie from one letter. Rude.' },
  { name: 'Connoisseur', min: 4500, icon: 'Gem', joke: 'Can taste the difference between sequels.' },
  { name: 'Visionary', min: 7000, icon: 'Eye', joke: 'Saw the plot twist in the trailer.' },
  { name: 'Luminary', min: 10000, icon: 'Sparkles', joke: 'Hollywood calls you for trivia.' },
  { name: 'Icon', min: 15000, icon: 'Star', joke: 'Has a star on the Walk of Fame. Self-installed.' },
  { name: 'Master', min: 25000, icon: 'Swords', joke: 'Duels people over the best Bond.' },
  { name: 'Grandmaster', min: 40000, icon: 'Crown', joke: 'Films quote YOU now.' },
  { name: 'Legend', min: 60000, icon: 'Flame', joke: 'The Academy renamed a category after you.' },
  { name: 'Mythic', min: 80000, icon: 'Zap', joke: 'Existed before cinema. Allegedly.' },
  { name: 'Immortal', min: 100000, icon: 'Infinity', joke: 'Go outside. The movies will wait.' },
] as const satisfies readonly Tier[];

/** Index in `TIERS` of the title earned for a given number of total rounds won. */
export function tierIndexFor(roundsWon: number): number {
  return TIERS.reduce((acc, t, i) => (roundsWon >= t.min ? i : acc), 0);
}

/** The title earned for a given number of total rounds won. */
export function tierFor(roundsWon: number): Tier {
  return TIERS[tierIndexFor(roundsWon)]!;
}

export interface TierProgress {
  tier: Tier;
  /** The next title, or null at the top. */
  next: Tier | null;
  /** Wins still needed for `next` (0 at the top). */
  toNext: number;
  /** 0..1 progress from `tier` to `next` (1 at the top). */
  ratio: number;
}

/** Current title and progress towards the next one. */
export function tierProgress(roundsWon: number): TierProgress {
  const index = tierIndexFor(roundsWon);
  const tier = TIERS[index]!;
  const next = TIERS[index + 1] ?? null;
  return {
    tier,
    next,
    toNext: next ? next.min - roundsWon : 0,
    ratio: next ? (roundsWon - tier.min) / (next.min - tier.min) : 1,
  };
}

/** One leg of a title bar's climb: progress within one title, from `from` to `to` (both 0..1). */
export interface TierClimbStep {
  tier: Tier;
  next: Tier | null;
  from: number;
  to: number;
}

/**
 * How a title bar moves from `fromWins` to `toWins` total rounds won: one step per title passed
 * through, so a bar that reaches the next title fills up, then carries on under the new one.
 */
export function tierClimb(fromWins: number, toWins: number): TierClimbStep[] {
  const end = Math.max(0, toWins);
  let wins = Math.min(Math.max(0, fromWins), end);
  const steps: TierClimbStep[] = [];
  for (;;) {
    const { tier, next, ratio } = tierProgress(wins);
    if (next && end >= next.min) {
      steps.push({ tier, next, from: ratio, to: 1 });
      wins = next.min;
      continue;
    }
    steps.push({ tier, next, from: ratio, to: tierProgress(end).ratio });
    return steps;
  }
}

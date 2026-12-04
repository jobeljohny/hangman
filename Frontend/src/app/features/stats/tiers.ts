import { LucideIcon } from '@lucide/angular';
import { TIERS as SHARED_TIERS, Tier as SharedTier, tierIndexFor } from '@hangman/shared';
import { CONTENT_ICONS } from '../../core/icons';

export interface Tier extends Omit<SharedTier, 'icon'> {
  readonly icon: LucideIcon;
}

/** Player titles, earned by total rounds won (data in @hangman/shared, icons resolved for Angular). */
export const TIERS: readonly Tier[] = SHARED_TIERS.map((t) => ({ ...t, icon: CONTENT_ICONS[t.icon] }));

/** The title earned for a given number of total rounds won. */
export function tierFor(roundsWon: number): Tier {
  return TIERS[tierIndexFor(roundsWon)];
}

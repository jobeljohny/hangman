import { LucideIcon } from '@lucide/angular';
import { ACHIEVEMENTS as SHARED_ACHIEVEMENTS, AchievementDef as SharedAchievementDef } from '@hangman/shared';
import { CONTENT_ICONS } from '../../core/icons';

export { achievementProgress } from '@hangman/shared';

export interface AchievementDef extends Omit<SharedAchievementDef, 'icon'> {
  readonly icon: LucideIcon;
}

/**
 * Display data for every achievement, in catalog order. The catalog itself lives in @hangman/shared
 * (shared/src/content/achievements.ts), shared with the Worker; this only resolves the icons.
 */
export const ACHIEVEMENTS: readonly AchievementDef[] = SHARED_ACHIEVEMENTS.map((a) => ({
  ...a,
  icon: CONTENT_ICONS[a.icon],
}));

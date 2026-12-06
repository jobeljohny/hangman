import { Lock, Trophy } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import {
  ACHIEVEMENTS,
  achievementProgress,
  type AchievementDef,
  type UnlockedAchievement,
  type UserStatistic,
} from '@hangman/shared';

import { AppText } from '@/components/app-text';
import { CONTENT_ICONS } from '@/components/content-icons';
import { Meter } from '@/components/meter';
import { SegmentedControl } from '@/components/segmented-control';
import { RADIUS, SPACE, useAppTheme } from '@/theme';

import { AchievementSheet, type AchievementDetail } from './achievement-sheet';

type Filter = 'all' | 'unlocked' | 'locked';
const FILTERS = [
  { value: 'all', label: 'All' },
  { value: 'unlocked', label: 'Unlocked' },
  { value: 'locked', label: 'Locked' },
] as const satisfies readonly { value: Filter; label: string }[];

const COLUMNS = 3;
/** Widened from the literal catalog type so every entry has the optional stat/target fields. */
const CATALOG: readonly AchievementDef[] = ACHIEVEMENTS;

/** Achievement grid with progress for locked counter achievements (same data and rules as the web). */
export function AchievementsSection({
  stats,
  unlocked,
  error,
}: {
  stats: UserStatistic;
  unlocked: UnlockedAchievement[] | undefined;
  error: boolean;
}) {
  const { colors } = useAppTheme();
  const [filter, setFilter] = useState<Filter>('all');
  const [detail, setDetail] = useState<AchievementDetail | null>(null);

  const unlockedAt = new Map((unlocked ?? []).map((u) => [u.id, u.unlockedAt]));
  const counters = { ...stats, unlocked: unlockedAt.size };
  const items = CATALOG.map((def) => ({ def, unlockedAt: unlockedAt.get(def.id) ?? null })).filter(
    (a) => filter === 'all' || (filter === 'unlocked') === (a.unlockedAt !== null),
  );

  return (
    <View style={[styles.root, { backgroundColor: colors.surface, borderColor: colors.border }]}>
      <View style={styles.header}>
        <View style={styles.titleRow}>
          <Trophy size={22} color={colors.accent} />
          <AppText variant="title" style={styles.title} accessibilityRole="header">
            Achievements
          </AppText>
        </View>
        <AppText color="textMuted">
          <AppText variant="heading" color="accent">
            {unlockedAt.size}
          </AppText>{' '}
          / {ACHIEVEMENTS.length}
        </AppText>
      </View>
      <Meter ratio={unlockedAt.size / ACHIEVEMENTS.length} label="Achievements unlocked" height={6} />
      <SegmentedControl accessibilityLabel="Filter achievements" options={FILTERS} value={filter} onChange={setFilter} />

      {error && (
        <AppText variant="caption" color="danger">
          Couldn&apos;t load your achievements. Pull down to try again.
        </AppText>
      )}

      <View style={styles.grid}>
        {items.map(({ def, unlockedAt: at }) => {
          const Icon = CONTENT_ICONS[def.icon];
          const done = at !== null;
          return (
            <Pressable
              key={def.id}
              accessibilityRole="button"
              accessibilityLabel={`${def.title}, ${done ? 'unlocked' : 'locked'}`}
              onPress={() => setDetail({ def, unlockedAt: at, progress: done ? null : achievementProgress(def, counters) })}
              style={({ pressed }) => [styles.cell, pressed && { opacity: 0.7, transform: [{ scale: 0.96 }] }]}>
              <View style={[styles.badge, { backgroundColor: done ? colors.accentSoft : colors.surfaceSunken }]}>
                <Icon size={26} color={done ? colors.accent : colors.textFaint} />
                {!done && (
                  <View style={[styles.lock, { backgroundColor: colors.surfaceRaised }]}>
                    <Lock size={10} color={colors.textMuted} />
                  </View>
                )}
              </View>
              <AppText variant="caption" color={done ? 'text' : 'textMuted'} numberOfLines={2} style={styles.name}>
                {def.title}
              </AppText>
            </Pressable>
          );
        })}
        {items.length === 0 && (
          <AppText color="textMuted" style={styles.empty}>
            {filter === 'unlocked' ? 'Nothing unlocked yet. Go win a round!' : 'You unlocked everything. Wow.'}
          </AppText>
        )}
      </View>

      <AchievementSheet detail={detail} onClose={() => setDetail(null)} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { borderWidth: 1, borderRadius: RADIUS.lg, padding: SPACE[4], gap: SPACE[3] },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: SPACE[2] },
  title: { fontSize: 28, lineHeight: 32 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -SPACE[1] },
  cell: {
    width: `${100 / COLUMNS}%`,
    alignItems: 'center',
    gap: SPACE[1],
    paddingVertical: SPACE[2],
    paddingHorizontal: SPACE[1],
    borderRadius: RADIUS.md,
    overflow: 'hidden',
    minHeight: 104,
  },
  badge: { width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center' },
  lock: { position: 'absolute', right: 0, bottom: 0, width: 20, height: 20, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  name: { textAlign: 'center' },
  empty: { width: '100%', textAlign: 'center', paddingVertical: SPACE[4] },
});

import { router } from 'expo-router';
import { ChevronRight, Flame, Trophy } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';
import { tierProgress } from '@hangman/shared';

import { AppText } from '@/components/app-text';
import { CONTENT_ICONS } from '@/components/content-icons';
import { Meter } from '@/components/meter';
import { useMyStats } from '@/services/queries';
import { RADIUS, SPACE, useAppTheme } from '@/theme';

/** Signed-in player's title, progress, highscore and streak; taps through to the Stats tab. */
export function PlayerSummary() {
  const { colors } = useAppTheme();
  const { data } = useMyStats();
  if (!data) return null;

  const s = data.statistics;
  const progress = tierProgress(s.roundsWon);
  const TierIcon = CONTENT_ICONS[progress.tier.icon];

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${s.username}, ${progress.tier.name}. Highscore ${s.highscore}, best streak ${s.bestStreak}. Open stats`}
      onPress={() => router.navigate('/stats')}
      android_ripple={{ color: colors.accentSoft }}
      style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
      <View style={styles.row}>
        <View style={[styles.badge, { backgroundColor: colors.accentSoft }]}>
          <TierIcon size={22} color={colors.accent} />
        </View>
        <View style={styles.grow}>
          <AppText variant="heading" numberOfLines={1}>
            {s.username}
          </AppText>
          <AppText variant="caption" color="accent" style={styles.tier}>
            {progress.tier.name.toUpperCase()}
          </AppText>
        </View>
        <View style={styles.stat}>
          <Trophy size={16} color={colors.textMuted} />
          <AppText variant="heading">{s.highscore}</AppText>
        </View>
        <View style={styles.stat}>
          <Flame size={16} color={colors.textMuted} />
          <AppText variant="heading">{s.bestStreak}</AppText>
        </View>
        <ChevronRight size={18} color={colors.textFaint} />
      </View>
      <Meter ratio={progress.ratio} label="Progress to next title" height={6} />
      <AppText variant="caption" color="textMuted">
        {progress.next
          ? `${progress.toNext} more ${progress.toNext === 1 ? 'win' : 'wins'} to become ${progress.next.name}`
          : 'Top title reached. You are a legend.'}
      </AppText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: RADIUS.md, padding: SPACE[4], gap: SPACE[2], overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: SPACE[3] },
  badge: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  grow: { flex: 1 },
  tier: { fontWeight: '700', letterSpacing: 1.2 },
  stat: { flexDirection: 'row', alignItems: 'center', gap: 4 },
});

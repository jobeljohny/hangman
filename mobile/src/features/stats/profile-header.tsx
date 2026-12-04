import { router } from 'expo-router';
import { ChevronRight, User } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';
import { tierProgress, type UserStatistic } from '@hangman/shared';

import { AppText } from '@/components/app-text';
import { Meter } from '@/components/meter';
import { RADIUS, SPACE, useAppTheme } from '@/theme';

/** Avatar, username, current title (tap → all titles) and progress to the next title. */
export function ProfileHeader({ stats }: { stats: UserStatistic }) {
  const { colors } = useAppTheme();
  const progress = tierProgress(stats.roundsWon);
  const fullName = [stats.firstName, stats.lastName].filter(Boolean).join(' ');

  return (
    <View style={styles.root}>
      <View style={styles.row}>
        <View style={[styles.avatar, { borderColor: colors.accent, backgroundColor: colors.accentSoft }]}>
          <User size={30} color={colors.accent} />
        </View>
        <View style={styles.who}>
          <AppText variant="title" numberOfLines={1} accessibilityRole="header">
            {stats.username.toUpperCase()}
          </AppText>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Title: ${progress.tier.name}. View all titles`}
            onPress={() => router.push('/titles')}
            hitSlop={8}
            style={[styles.tier, { backgroundColor: colors.accent }]}>
            <AppText variant="caption" color="onAccent" style={styles.tierText}>
              {progress.tier.name.toUpperCase()}
            </AppText>
            <ChevronRight size={14} color={colors.onAccent} />
          </Pressable>
          {fullName ? (
            <AppText variant="label" color="textMuted">
              {fullName}
            </AppText>
          ) : null}
        </View>
      </View>
      <View style={styles.progress}>
        <Meter ratio={progress.ratio} label="Progress to next title" />
        <AppText variant="label" color="textMuted">
          {progress.next ? (
            <>
              <AppText variant="label" style={styles.bold}>
                {progress.toNext}
              </AppText>{' '}
              more {progress.toNext === 1 ? 'win' : 'wins'} to become{' '}
              <AppText variant="label" style={styles.bold}>
                {progress.next.name}
              </AppText>
            </>
          ) : (
            'Top title reached. You are a legend.'
          )}
        </AppText>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: SPACE[4] },
  row: { flexDirection: 'row', alignItems: 'center', gap: SPACE[4] },
  avatar: { width: 72, height: 72, borderRadius: 36, borderWidth: 3, alignItems: 'center', justifyContent: 'center' },
  who: { flex: 1, gap: SPACE[1], alignItems: 'flex-start' },
  tier: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    paddingLeft: SPACE[3],
    paddingRight: SPACE[2],
    paddingVertical: 4,
    borderRadius: RADIUS.pill,
  },
  tierText: { fontWeight: '700', letterSpacing: 1.5 },
  progress: { gap: SPACE[2] },
  bold: { fontWeight: '700' },
});

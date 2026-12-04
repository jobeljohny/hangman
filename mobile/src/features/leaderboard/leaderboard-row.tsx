import { Flame, Trophy } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';
import { tierFor, type LeaderboardEntry } from '@hangman/shared';

import { AppText } from '@/components/app-text';
import { CONTENT_ICONS } from '@/components/content-icons';
import { RADIUS, SPACE, useAppTheme } from '@/theme';

export interface RankedEntry extends LeaderboardEntry {
  pos: number;
}

/** "you" marker next to the signed-in player's name. */
export function YouTag() {
  const { colors } = useAppTheme();
  return (
    <View style={[styles.you, { backgroundColor: colors.accent }]}>
      <AppText variant="caption" color="onAccent" style={styles.youText}>
        you
      </AppText>
    </View>
  );
}

/** One ranked player below the podium. */
export function LeaderboardRow({ entry, isMe }: { entry: RankedEntry; isMe: boolean }) {
  const { colors } = useAppTheme();
  const tier = tierFor(entry.roundsWon);
  const TierIcon = CONTENT_ICONS[tier.icon];
  return (
    <View
      accessible
      accessibilityLabel={`Rank ${entry.pos}, ${entry.username}${isMe ? ' (you)' : ''}, ${tier.name}, ${entry.highscore} points, best streak ${entry.bestStreak}, ${entry.achievements} achievements`}
      style={[
        styles.row,
        { backgroundColor: isMe ? colors.accentSoft : colors.surface, borderColor: isMe ? colors.accent : colors.border },
      ]}>
      <AppText variant="heading" color="textMuted" style={styles.rank}>
        {entry.pos}
      </AppText>
      <View style={styles.player}>
        <View style={styles.nameRow}>
          <AppText variant="heading" numberOfLines={1} style={styles.name}>
            {entry.username}
          </AppText>
          {isMe && <YouTag />}
        </View>
        <View style={styles.meta}>
          <TierIcon size={13} color={colors.accent} />
          <AppText variant="caption" color="textMuted">
            {tier.name}
          </AppText>
          <Flame size={13} color={colors.textFaint} />
          <AppText variant="caption" color="textMuted">
            {entry.bestStreak}
          </AppText>
          <Trophy size={13} color={colors.textFaint} />
          <AppText variant="caption" color="textMuted">
            {entry.achievements}
          </AppText>
        </View>
      </View>
      <AppText variant="title" style={styles.score}>
        {entry.highscore}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACE[3],
    paddingVertical: SPACE[2],
    paddingHorizontal: SPACE[3],
    borderRadius: RADIUS.md,
    borderWidth: 1,
    minHeight: 64,
  },
  rank: { width: 32, textAlign: 'center', fontVariant: ['tabular-nums'] },
  player: { flex: 1, gap: 2 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: SPACE[2] },
  name: { flexShrink: 1 },
  meta: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  score: { fontSize: 26, lineHeight: 30, fontVariant: ['tabular-nums'] },
  you: { borderRadius: RADIUS.pill, paddingHorizontal: 6, paddingVertical: 1 },
  youText: { fontSize: 11, fontWeight: '700', lineHeight: 14 },
});

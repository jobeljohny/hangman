import { Flame, Trophy } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';
import { tierFor, type LeaderboardEntry, formatRank } from '@hangman/shared';

import { AppText } from '@/components/app-text';
import { CONTENT_ICONS } from '@/components/content-icons';
import { FONT, RADIUS, SPACE, useAppTheme } from '@/theme';

export interface RankedEntry extends LeaderboardEntry {
  pos: number;
}

/** "YOU" marker next to the signed-in player's name. */
export function YouTag() {
  const { colors } = useAppTheme();
  return (
    <View style={[styles.you, { backgroundColor: colors.accent }]}>
      <AppText color="onAccent" style={styles.youText}>
        YOU
      </AppText>
    </View>
  );
}

/** Column captions above the list: Rank / Player / Score (the web's table header on phones). */
export function ListHeader() {
  const { colors } = useAppTheme();
  return (
    <View style={[styles.row, styles.head, { borderBottomColor: colors.border }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <AppText color="textMuted" numberOfLines={1} style={[styles.th, styles.rank]}>
        RANK
      </AppText>
      <AppText color="textMuted" style={[styles.th, styles.player]}>
        PLAYER
      </AppText>
      <AppText color="textMuted" style={styles.th}>
        SCORE
      </AppText>
    </View>
  );
}

/** One ranked player below the podium: a flat table row separated by a hairline. */
export function LeaderboardRow({ entry, isMe, first }: { entry: RankedEntry; isMe: boolean; first?: boolean }) {
  const { colors } = useAppTheme();
  const tier = tierFor(entry.roundsWon);
  const TierIcon = CONTENT_ICONS[tier.icon];
  return (
    <View
      accessible
      accessibilityLabel={`Rank ${formatRank(entry.pos)}, ${entry.username}${isMe ? ' (you)' : ''}, ${tier.name}, ${entry.highscore} points, best streak ${entry.bestStreak}, ${entry.achievements} achievements`}
      style={[
        styles.row,
        styles.body,
        { borderTopColor: colors.border },
        first && styles.noTopBorder,
        isMe && { backgroundColor: colors.accentSoft },
      ]}>
      <AppText color="textMuted" style={[styles.rankNum, styles.rank]}>
        {formatRank(entry.pos)}
      </AppText>
      <View style={styles.player}>
        <View style={styles.nameRow}>
          <AppText numberOfLines={1} style={styles.name}>
            {entry.username}
          </AppText>
          {isMe && <YouTag />}
        </View>
        <View style={styles.meta}>
          <TierIcon size={12} color={colors.accent} />
          <AppText color="textMuted" style={styles.tier}>
            {tier.name.toUpperCase()}
          </AppText>
          <Flame size={11} color={colors.accent} style={styles.gapLeft} />
          <AppText color="textMuted" style={styles.mini}>
            {entry.bestStreak}
          </AppText>
          <Trophy size={11} color={colors.accent} style={styles.gapLeft} />
          <AppText color="textMuted" style={styles.mini}>
            {entry.achievements}
          </AppText>
        </View>
      </View>
      <AppText color="accent" style={styles.score}>
        {entry.highscore}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: SPACE[2] },
  head: { paddingVertical: SPACE[2], borderBottomWidth: StyleSheet.hairlineWidth },
  body: { paddingVertical: SPACE[3], borderTopWidth: StyleSheet.hairlineWidth, minHeight: 64 },
  noTopBorder: { borderTopWidth: 0 },
  th: { fontSize: 11, fontWeight: '600', letterSpacing: 1 },
  rank: { width: 46, textAlign: 'center' },
  rankNum: { fontFamily: FONT.display, fontSize: 18, lineHeight: 22, fontVariant: ['tabular-nums'] },
  player: { flex: 1, minWidth: 0, gap: 2, paddingHorizontal: SPACE[2] },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: SPACE[2] },
  name: { flexShrink: 1, fontFamily: FONT.display, fontSize: 18, lineHeight: 22, letterSpacing: 0.5 },
  meta: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  tier: { fontSize: 11, fontWeight: '600', letterSpacing: 1 },
  mini: { fontSize: 12, fontVariant: ['tabular-nums'] },
  gapLeft: { marginLeft: SPACE[2] },
  score: { fontFamily: FONT.display, fontSize: 22, lineHeight: 26, fontVariant: ['tabular-nums'], paddingLeft: SPACE[2] },
  you: { borderRadius: RADIUS.pill, paddingHorizontal: 8, paddingVertical: 1 },
  youText: { fontSize: 10, fontWeight: '700', lineHeight: 14 },
});

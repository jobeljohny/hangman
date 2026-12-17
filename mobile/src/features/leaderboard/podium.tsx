import { Flame, Trophy } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';
import { tierFor } from '@hangman/shared';

import { AppText } from '@/components/app-text';
import { CONTENT_ICONS } from '@/components/content-icons';
import { FONT, SPACE, useAppTheme } from '@/theme';

import { type RankedEntry } from './leaderboard-row';

const MEDALS: Record<number, string> = { 1: '#f5c542', 2: '#c4c9d1', 3: '#d08a52' };

/** Top three as a quiet strip (no boxes), arranged 2-1-3 so the winner sits in the middle (as on the web). */
export function Podium({ top, me }: { top: RankedEntry[]; me: string | null }) {
  const { colors } = useAppTheme();
  const [first, second, third] = top;
  const order = [second, first, third].filter((e): e is RankedEntry => !!e);
  return (
    <View style={[styles.podium, { borderBottomColor: colors.border }]}>
      {order.map((e) => (
        <Place key={e.username} entry={e} isMe={e.username === me} />
      ))}
    </View>
  );
}

function Place({ entry, isMe }: { entry: RankedEntry; isMe: boolean }) {
  const first = entry.pos === 1;
  const medal = MEDALS[entry.pos]!;
  const { colors } = useAppTheme();
  const tier = tierFor(entry.roundsWon);
  const TierIcon = CONTENT_ICONS[tier.icon];
  return (
    <View
      accessible
      accessibilityLabel={`Place ${entry.pos}, ${entry.username}${isMe ? ' (you)' : ''}, ${tier.name}, ${entry.highscore} points, best streak ${entry.bestStreak}, ${entry.achievements} achievements`}
      style={styles.place}>
      <View style={[styles.medal, first && styles.medalFirst, { backgroundColor: medal }]}>
        <AppText style={[styles.medalText, first && styles.medalTextFirst]}>{entry.pos}</AppText>
      </View>
      <AppText numberOfLines={1} style={[styles.name, first && styles.nameFirst]}>
        {entry.username}
      </AppText>
      <View style={styles.tier}>
        <TierIcon size={11} color={colors.accent} />
        <AppText color="textMuted" numberOfLines={1} style={styles.tierText}>
          {tier.name.toUpperCase()}
        </AppText>
      </View>
      <AppText style={[styles.score, first && styles.scoreFirst, { color: medal }]}>{entry.highscore}</AppText>
      <View style={styles.stats}>
        <Flame size={11} color={colors.accent} />
        <AppText color="textMuted" style={styles.stat}>
          {entry.bestStreak}
        </AppText>
        <Trophy size={11} color={colors.accent} style={styles.statGap} />
        <AppText color="textMuted" style={styles.stat}>
          {entry.achievements}
        </AppText>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  podium: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: SPACE[2],
    marginTop: SPACE[5],
    paddingBottom: SPACE[3],
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  place: { flex: 1, minWidth: 0, alignItems: 'center', gap: 2 },
  medal: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', marginBottom: SPACE[1] },
  medalFirst: { width: 40, height: 40, borderRadius: 20 },
  medalText: { fontFamily: FONT.display, fontSize: 18, lineHeight: 22, color: '#1a1a1a' },
  medalTextFirst: { fontSize: 22, lineHeight: 26 },
  name: { maxWidth: '100%', fontFamily: FONT.display, fontSize: 16, lineHeight: 20, letterSpacing: 0.5 },
  nameFirst: { fontSize: 19, lineHeight: 23 },
  score: { marginTop: SPACE[1], fontFamily: FONT.display, fontSize: 26, lineHeight: 28 },
  scoreFirst: { fontSize: 35, lineHeight: 37 },
  tier: { maxWidth: '100%', flexDirection: 'row', alignItems: 'center', gap: 3, marginTop: -3 },
  tierText: { flexShrink: 1, fontSize: 10, fontWeight: '600', letterSpacing: 0.6 },
  stats: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  stat: { fontSize: 12, fontVariant: ['tabular-nums'] },
  statGap: { marginLeft: SPACE[2] },
});

import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { FONT, RADIUS, SPACE, useAppTheme } from '@/theme';

import { YouTag, type RankedEntry } from './leaderboard-row';

const MEDALS: Record<number, string> = { 1: '#f5c542', 2: '#c4c9d1', 3: '#d08a52' };

/** Top three, arranged 2-1-3 so the winner sits in the middle (as on the web). */
export function Podium({ top, me }: { top: RankedEntry[]; me: string | null }) {
  const [first, second, third] = top;
  const order = [second, first, third].filter((e): e is RankedEntry => !!e);
  return (
    <View style={styles.podium}>
      {order.map((e) => (
        <Place key={e.username} entry={e} isMe={e.username === me} />
      ))}
    </View>
  );
}

function Place({ entry, isMe }: { entry: RankedEntry; isMe: boolean }) {
  const { colors } = useAppTheme();
  const first = entry.pos === 1;
  const medal = MEDALS[entry.pos]!;
  return (
    <View
      accessible
      accessibilityLabel={`Place ${entry.pos}, ${entry.username}${isMe ? ' (you)' : ''}, ${entry.highscore} points`}
      style={[
        styles.place,
        first && styles.first,
        { backgroundColor: colors.surface, borderColor: isMe ? colors.accent : colors.border, borderTopColor: medal },
      ]}>
      <View style={[styles.medal, first && styles.medalFirst, { backgroundColor: medal }]}>
        <AppText style={[styles.medalText, first && styles.medalTextFirst]}>{entry.pos}</AppText>
      </View>
      <AppText variant="heading" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={styles.name}>
        {entry.username}
      </AppText>
      {isMe && <YouTag />}
      <AppText variant="title" style={[styles.score, first && styles.scoreFirst, { color: medal }]}>
        {entry.highscore}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  podium: { flexDirection: 'row', alignItems: 'flex-end', gap: SPACE[2] },
  place: {
    flex: 1,
    alignItems: 'center',
    gap: SPACE[1],
    paddingVertical: SPACE[3],
    paddingHorizontal: SPACE[2],
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderTopWidth: 3,
  },
  first: { paddingVertical: SPACE[5] },
  medal: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  medalFirst: { width: 40, height: 40, borderRadius: 20 },
  medalText: { fontFamily: FONT.display, fontSize: 18, lineHeight: 22, color: '#1a1a1a' },
  medalTextFirst: { fontSize: 22, lineHeight: 26 },
  name: { maxWidth: '100%' },
  score: { fontSize: 28, lineHeight: 32 },
  scoreFirst: { fontSize: 36, lineHeight: 40 },
});

import { ChevronDown, ChevronUp } from 'lucide-react-native';
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import { rankChange, type DuelPlayer, type DuelStanding } from '@hangman/shared';

import { AppText } from '@/components/app-text';
import { FONT, RADIUS, SPACE, useAppTheme } from '@/theme';
import { DuelAvatar } from './duel-avatar';

const ROW = 56;
const GAP = SPACE[2];

interface Row {
  s: DuelStanding;
  name: string;
  change: number;
  /** Rows to slide in from (previous position − new position). */
  from: number;
  points: number | null;
}

interface DuelStandingsProps {
  standings: readonly DuelStanding[];
  players: ReadonlyMap<string, DuelPlayer>;
  meUid: string;
  /** Points earned this round, shown as "+n". */
  points?: Readonly<Record<string, number>> | null;
  /** Slide rows from their previous places. */
  animate?: boolean;
}

/** Same rows as the web: previous order by previous rank (ties in the current order). */
function toRows(standings: readonly DuelStanding[], players: ReadonlyMap<string, DuelPlayer>, points?: Readonly<Record<string, number>> | null): Row[] {
  const prevOrder = standings
    .map((s, i) => ({ uid: s.uid, key: s.prevRank ?? s.rank, i }))
    .sort((a, b) => a.key - b.key || a.i - b.i)
    .map((x) => x.uid);
  return standings.map((s, i) => ({
    s,
    name: players.get(s.uid)?.username ?? 'Player',
    change: rankChange(s),
    from: s.prevRank === null ? 0 : prevOrder.indexOf(s.uid) - i,
    points: points ? (points[s.uid] ?? 0) : null,
  }));
}

/**
 * Standings table. Rows start at their previous position and slide to the new one, with ▲/▼ for places
 * gained or lost. Shared ranks (ties) show the same number.
 */
export function DuelStandings({ standings, players, meUid, points, animate = false }: DuelStandingsProps) {
  const reduceMotion = useReducedMotion();
  const rows = toRows(standings, players, points);
  return (
    <View style={styles.list}>
      {rows.map((row) => (
        <StandingRow key={row.s.uid} row={row} me={row.s.uid === meUid} animate={animate && !reduceMotion} />
      ))}
    </View>
  );
}

function StandingRow({ row, me, animate }: { row: Row; me: boolean; animate: boolean }) {
  const { colors } = useAppTheme();
  const { s } = row;
  const offset = useSharedValue(animate ? row.from * (ROW + GAP) : 0);
  useEffect(() => {
    offset.value = withDelay(250, withTiming(0, { duration: 700, easing: Easing.out(Easing.cubic) }));
  }, [offset]);
  const slide = useAnimatedStyle(() => ({ transform: [{ translateY: offset.value }] }));

  const first = s.rank === 1 && !s.left;
  const parts = [
    `${s.rank}. ${row.name}${me ? ' (you)' : ''}${s.left ? ', left' : ''}`,
    `${s.score} points`,
    row.points !== null ? `plus ${row.points} this round` : '',
    row.change > 0 ? `up ${row.change}` : row.change < 0 ? `down ${-row.change}` : '',
  ];

  return (
    <Animated.View
      accessible
      accessibilityLabel={parts.filter(Boolean).join(', ')}
      style={[
        styles.row,
        { backgroundColor: me ? colors.accentSoft : colors.surface, borderColor: me ? colors.accent : colors.border, zIndex: row.from > 0 ? 1 : 0 },
        s.left && styles.left,
        slide,
      ]}>
      <AppText color={first ? 'accent' : 'textMuted'} style={styles.rank}>
        {s.rank}
      </AppText>
      <DuelAvatar uid={s.uid} name={row.name} size={32} />
      <AppText numberOfLines={1} style={styles.name}>
        {row.name}
        {me && <AppText variant="caption" color="textMuted">{'  you'}</AppText>}
        {s.left && <AppText variant="caption" color="textMuted">{'  left'}</AppText>}
      </AppText>
      {row.points !== null && (
        <AppText variant="caption" color={row.points ? 'success' : 'textFaint'} style={styles.points}>
          +{row.points}
        </AppText>
      )}
      <View style={styles.change}>
        {row.change > 0 && (
          <>
            <ChevronUp size={14} color={colors.success} strokeWidth={3} />
            <AppText variant="caption" color="success" style={styles.points}>
              {row.change}
            </AppText>
          </>
        )}
        {row.change < 0 && (
          <>
            <ChevronDown size={14} color={colors.danger} strokeWidth={3} />
            <AppText variant="caption" color="danger" style={styles.points}>
              {-row.change}
            </AppText>
          </>
        )}
      </View>
      <AppText style={styles.score}>{s.score}</AppText>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  list: { gap: GAP, alignSelf: 'stretch' },
  row: {
    height: ROW,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACE[2],
    paddingHorizontal: SPACE[3],
    borderWidth: 1,
    borderRadius: RADIUS.md,
  },
  left: { opacity: 0.5 },
  rank: { width: 22, fontFamily: FONT.display, fontSize: 22, lineHeight: 24, textAlign: 'center' },
  name: { flex: 1, fontWeight: '600' },
  points: { fontWeight: '700' },
  change: { width: 32, flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end' },
  score: { minWidth: 40, textAlign: 'right', fontFamily: FONT.display, fontSize: 24, lineHeight: 26, fontVariant: ['tabular-nums'] },
});

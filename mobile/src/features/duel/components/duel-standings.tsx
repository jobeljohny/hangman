import { ChevronDown, ChevronUp } from 'lucide-react-native';
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import { rankChange, type DuelPlayer, type DuelStanding } from '@hangman/shared';

import { AppText } from '@/components/app-text';
import { FONT, RADIUS, SPACE, useAppTheme } from '@/theme';
import { DuelAvatar } from './duel-avatar';
import { Fade, MEDALS, YouTag } from './duel-ui';

const ROW = 62;
const GAP = 2;

interface Row {
  s: DuelStanding;
  name: string;
  change: number;
  /** Rows to slide in from (previous position − new position). */
  from: number;
  points: number | null;
  /** Race bar: share of the leader's score now, and before this round's points (0–1). */
  bar: number;
  barFrom: number;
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
function toRows(
  standings: readonly DuelStanding[],
  players: ReadonlyMap<string, DuelPlayer>,
  points?: Readonly<Record<string, number>> | null,
): Row[] {
  const prevOrder = standings
    .map((s, i) => ({ uid: s.uid, key: s.prevRank ?? s.rank, i }))
    .sort((a, b) => a.key - b.key || a.i - b.i)
    .map((x) => x.uid);
  const top = Math.max(1, ...standings.map((s) => s.score));
  const topBefore = Math.max(1, ...standings.map((s) => s.score - (points?.[s.uid] ?? 0)));
  return standings.map((s, i) => {
    const earned = points ? (points[s.uid] ?? 0) : null;
    return {
      s,
      name: players.get(s.uid)?.username ?? 'Player',
      change: rankChange(s),
      from: s.prevRank === null ? 0 : prevOrder.indexOf(s.uid) - i,
      points: earned,
      bar: s.score / top,
      barFrom: (s.score - (earned ?? 0)) / topBefore,
    };
  });
}

/**
 * Standings as a race (as on the web): medals for the podium, a bar per player measured against the
 * leader that grows by this round's points, ▲/▼ for places gained or lost. Rows start at their previous
 * position and slide to the new one. Shared ranks (ties) show the same number.
 */
export function DuelStandings({ standings, players, meUid, points, animate = false }: DuelStandingsProps) {
  const reduceMotion = useReducedMotion();
  const rows = toRows(standings, players, points);
  return (
    <View style={styles.list}>
      {rows.map((row, i) => (
        <StandingRow key={row.s.uid} row={row} me={row.s.uid === meUid} animate={animate && !reduceMotion} first={i === 0} />
      ))}
    </View>
  );
}

function StandingRow({ row, me, animate, first: firstRow }: { row: Row; me: boolean; animate: boolean; first: boolean }) {
  const { colors } = useAppTheme();
  const { s } = row;
  const offset = useSharedValue(animate ? row.from * (ROW + GAP) : 0);
  const bar = useSharedValue(animate ? row.barFrom : row.bar);
  useEffect(() => {
    offset.value = withDelay(250, withTiming(0, { duration: 700, easing: Easing.out(Easing.cubic) }));
    bar.value = withDelay(350, withTiming(row.bar, { duration: 900, easing: Easing.out(Easing.cubic) }));
  }, [offset, bar, row.bar]);
  const slide = useAnimatedStyle(() => ({ transform: [{ translateY: offset.value }] }));
  const fill = useAnimatedStyle(() => ({ width: `${bar.value * 100}%` }));

  const medal = s.left ? undefined : MEDALS[s.rank];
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
        { zIndex: row.from > 0 ? 1 : 0 },
        !firstRow && !me && { borderTopColor: colors.border, borderTopWidth: StyleSheet.hairlineWidth },
        s.left && styles.left,
        slide,
      ]}>
      {me && <Fade color={colors.accent} opacity={0.14} />}
      <View style={styles.rankCell}>
        {medal ? (
          <View style={[styles.medal, { backgroundColor: medal }]}>
            <AppText style={styles.medalText}>{s.rank}</AppText>
          </View>
        ) : (
          <AppText color="textMuted" style={styles.rank}>
            {s.rank}
          </AppText>
        )}
      </View>
      <DuelAvatar uid={s.uid} name={row.name} size={34} />
      <View style={styles.main}>
        <View style={styles.nameRow}>
          <AppText numberOfLines={1} style={styles.name}>
            {row.name}
          </AppText>
          {me && <YouTag />}
          {s.left && (
            <AppText variant="caption" color="textMuted">
              left
            </AppText>
          )}
        </View>
        <View style={[styles.track, { backgroundColor: colors.surfaceRaised }]}>
          <Animated.View style={[styles.fill, { backgroundColor: medal && s.rank === 1 ? medal : colors.accent }, fill]} />
        </View>
      </View>
      <View style={styles.change}>
        {row.change > 0 && (
          <>
            <ChevronUp size={14} color={colors.success} strokeWidth={3} />
            <AppText variant="caption" color="success" style={styles.bold}>
              {row.change}
            </AppText>
          </>
        )}
        {row.change < 0 && (
          <>
            <ChevronDown size={14} color={colors.danger} strokeWidth={3} />
            <AppText variant="caption" color="danger" style={styles.bold}>
              {-row.change}
            </AppText>
          </>
        )}
      </View>
      <View style={styles.tally}>
        <AppText style={[styles.score, medal && s.rank === 1 ? { color: medal } : null]}>{s.score}</AppText>
        {row.points !== null && (
          <AppText color={row.points ? 'success' : 'textFaint'} style={styles.points}>
            +{row.points}
          </AppText>
        )}
      </View>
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
    paddingHorizontal: SPACE[2],
    borderRadius: RADIUS.md,
    overflow: 'hidden',
  },
  left: { opacity: 0.45 },
  rankCell: { width: 28, alignItems: 'center' },
  rank: { fontFamily: FONT.display, fontSize: 22, lineHeight: 24 },
  medal: { width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  medalText: { fontFamily: FONT.display, fontSize: 16, lineHeight: 18, color: '#1a1a1a', paddingTop: 2 },
  main: { flex: 1, minWidth: 0, gap: 6 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: SPACE[2] },
  name: { flexShrink: 1, fontFamily: FONT.display, fontSize: 19, lineHeight: 21, letterSpacing: 0.6 },
  track: { height: 4, borderRadius: RADIUS.pill, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: RADIUS.pill },
  change: { width: 30, flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end' },
  bold: { fontWeight: '700' },
  tally: { minWidth: 46, alignItems: 'flex-end' },
  score: { fontFamily: FONT.display, fontSize: 26, lineHeight: 28, fontVariant: ['tabular-nums'] },
  points: { fontSize: 11, lineHeight: 13, fontWeight: '700' },
});

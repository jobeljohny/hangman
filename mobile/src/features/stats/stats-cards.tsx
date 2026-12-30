import { Award, Crown, Flame, Gamepad2, Medal, Repeat, Swords, Trophy, Users, type LucideIcon } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';
import { summarizeStats, type UserStat, formatRank } from '@hangman/shared';

import { AppText } from '@/components/app-text';
import { RADIUS, SPACE, useAppTheme } from '@/theme';

/** Highscore + global rank, round record, best streak and six counters: the web stats page, phone layout. */
export function StatsCards({ data }: { data: UserStat }) {
  const { colors } = useAppTheme();
  const s = data.statistics;
  const d = summarizeStats(s);
  const card = { backgroundColor: colors.surface, borderColor: colors.border };

  return (
    <View style={styles.root}>
      <View style={styles.pair}>
        <Hero icon={Trophy} value={String(s.highscore)} label="Highscore" highlight />
        <Hero icon={Crown} value={`#${formatRank(data.rank)}`} label="Global rank" />
      </View>

      <View style={[styles.card, card]}>
        <AppText variant="caption" color="textMuted" style={styles.cap}>
          ROUND RECORD
        </AppText>
        <View
          accessible
          accessibilityRole="image"
          accessibilityLabel={`${s.roundsWon} rounds won, ${d.roundsLost} lost`}
          style={styles.record}>
          {d.roundsPlayed === 0 ? (
            <View style={[styles.bar, { flex: 1, backgroundColor: colors.surfaceRaised }]} />
          ) : (
            <>
              {s.roundsWon > 0 && <View style={[styles.bar, { flex: d.wonRatio, backgroundColor: colors.success }]} />}
              {d.roundsLost > 0 && <View style={[styles.bar, { flex: 1 - d.wonRatio, backgroundColor: colors.danger }]} />}
            </>
          )}
        </View>
        <View style={styles.legend}>
          <Legend color={colors.success} value={s.roundsWon} label="won" />
          <Legend color={colors.danger} value={d.roundsLost} label="lost" />
        </View>
      </View>

      <View style={[styles.card, card, s.bestStreak > 0 && { borderColor: colors.accent }]}>
        <AppText variant="caption" color="textMuted" style={styles.cap}>
          BEST STREAK
        </AppText>
        <View style={styles.flameRow}>
          <Flame size={30} color={s.bestStreak > 0 ? colors.accent : colors.textFaint} />
          <AppText variant="display" style={styles.big}>
            {s.bestStreak}
          </AppText>
          <AppText color="textMuted">{s.bestStreak === 1 ? 'round' : 'rounds'} in a row</AppText>
        </View>
        <AppText variant="caption" color="textMuted">
          {s.bestStreak === 0 ? 'Win a round to start a streak' : 'Most rounds won in a row in a single game'}
        </AppText>
      </View>

      <View style={styles.grid}>
        <Tile icon={Gamepad2} value={s.gamesPlayed} label="Games played" />
        <Tile icon={Award} value={s.roundsWon} label="Rounds won" />
        <Tile icon={Swords} value={d.roundsPlayed} label="Rounds played" />
        <Tile icon={Repeat} value={d.avgWinsPerGame} label="Avg wins / game" />
        <Tile icon={Users} value={s.duelsPlayed ?? 0} label="Duels played" />
        <Tile icon={Medal} value={s.duelsWon ?? 0} label="Duels won" />
      </View>
    </View>
  );
}

function Hero({ icon: Icon, value, label, highlight }: { icon: LucideIcon; value: string; label: string; highlight?: boolean }) {
  const { colors } = useAppTheme();
  return (
    <View
      accessible
      accessibilityLabel={`${label} ${value}`}
      style={[
        styles.card,
        styles.hero,
        { backgroundColor: highlight ? colors.accentSoft : colors.surface, borderColor: highlight ? colors.accent : colors.border },
      ]}>
      <View style={styles.heroIcon}>
        <Icon size={64} color={highlight ? colors.accent : colors.textFaint} strokeWidth={1.5} opacity={0.35} />
      </View>
      <AppText variant="display" color={highlight ? 'accent' : 'text'} style={styles.big}>
        {value}
      </AppText>
      <AppText variant="caption" color="textMuted" style={styles.cap}>
        {label.toUpperCase()}
      </AppText>
    </View>
  );
}

function Legend({ color, value, label }: { color: string; value: number; label: string }) {
  return (
    <View style={styles.legendItem}>
      <View style={[styles.dot, { backgroundColor: color }]} />
      <AppText variant="heading">{value}</AppText>
      <AppText color="textMuted">{label}</AppText>
    </View>
  );
}

function Tile({ icon: Icon, value, label }: { icon: LucideIcon; value: number; label: string }) {
  const { colors } = useAppTheme();
  return (
    <View
      accessible
      accessibilityLabel={`${label} ${value}`}
      style={[styles.card, styles.tile, { backgroundColor: colors.surface, borderColor: colors.border }]}>
      <Icon size={22} color={colors.accent} />
      <AppText variant="title" style={styles.tileValue}>
        {value}
      </AppText>
      <AppText variant="caption" color="textMuted" style={styles.cap}>
        {label.toUpperCase()}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: SPACE[3] },
  pair: { flexDirection: 'row', gap: SPACE[3] },
  card: { borderWidth: 1, borderRadius: RADIUS.lg, padding: SPACE[4], gap: SPACE[2], overflow: 'hidden' },
  hero: { flex: 1, minHeight: 120, justifyContent: 'flex-end' },
  heroIcon: { position: 'absolute', right: -8, bottom: -8 },
  big: { fontSize: 48, lineHeight: 52 },
  cap: { fontWeight: '600', letterSpacing: 1.2 },
  record: { flexDirection: 'row', gap: 4, height: 14 },
  bar: { height: '100%', borderRadius: RADIUS.pill },
  legend: { flexDirection: 'row', gap: SPACE[5] },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: SPACE[1] },
  dot: { width: 10, height: 10, borderRadius: 5 },
  flameRow: { flexDirection: 'row', alignItems: 'center', gap: SPACE[2] },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACE[3] },
  tile: { flexBasis: '47%', flexGrow: 1, gap: SPACE[1] },
  tileValue: { fontSize: 32, lineHeight: 36 },
});

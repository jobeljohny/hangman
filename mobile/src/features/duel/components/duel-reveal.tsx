import { Clapperboard, Skull, Zap } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeIn, FadeInDown, ZoomIn } from 'react-native-reanimated';
import { DUEL_REVEAL_MS, type DuelPlayer, type DuelReveal as Reveal } from '@hangman/shared';

import { AppText } from '@/components/app-text';
import { WordDisplay } from '@/features/game/components/word-display';
import { FONT, SPACE, useAppTheme } from '@/theme';
import { DuelAvatar } from './duel-avatar';
import { Countdown, Kicker } from './duel-ui';

interface DuelRevealProps {
  reveal: Reveal;
  rounds: number;
  players: readonly DuelPlayer[];
  meUid: string;
  secondsLeft: number;
  /** Local epoch ms at which the reveal ends, for the draining bar. */
  deadline: number | null;
}

/** After a round: the title on the game's letter slots, who cracked it (fastest first) and who missed. */
export function DuelReveal({ reveal, rounds, players, meUid, secondsLeft, deadline }: DuelRevealProps) {
  const { colors } = useAppTheme();
  const last = reveal.round >= rounds;
  const byId = new Map(players.map((p) => [p.uid, p]));
  const missed = players.filter((p) => p.status !== 'left' && !reveal.solvers.includes(p.uid));
  const template = reveal.title.trim().split(/\s+/).join('/');

  return (
    <View style={styles.root}>
      <Kicker>{`Round ${reveal.round} of ${rounds}`}</Kicker>
      <AppText color="textMuted">The movie was</AppText>
      <Animated.View
        entering={FadeIn.duration(300)}
        accessible
        accessibilityRole="header"
        accessibilityLiveRegion="polite"
        accessibilityLabel={`${reveal.title}${reveal.year ? ` (${reveal.year})` : ''}`}
        style={styles.title}>
        <WordDisplay template={template} flash={null} />
      </Animated.View>
      {reveal.year ? (
        <View style={styles.year} importantForAccessibility="no-hide-descendants">
          <Clapperboard size={15} color={colors.accent} />
          <AppText color="textMuted" style={styles.yearText}>
            {reveal.year}
          </AppText>
        </View>
      ) : null}

      <View style={[styles.outcome, { borderTopColor: colors.border }]}>
        {reveal.solvers.length ? (
          <>
            <Kicker>Cracked it</Kicker>
            <View style={styles.solvers}>
              {reveal.solvers.map((uid, i) => {
                const name = byId.get(uid)?.username ?? 'Player';
                const me = uid === meUid;
                const points = reveal.points[uid] ?? 0;
                return (
                  <Animated.View
                    key={uid}
                    entering={FadeInDown.delay(500 + i * 160).duration(400)}
                    accessible
                    accessibilityLabel={`${name}${me ? ' (you)' : ''} solved it${i === 0 && reveal.solvers.length > 1 ? ' fastest' : ''}, plus ${points}`}
                    style={styles.solver}>
                    <View>
                      <View style={[styles.ring, { borderColor: me ? colors.accent : colors.success }]}>
                        <DuelAvatar uid={uid} name={name} size={50} />
                      </View>
                      {i === 0 && reveal.solvers.length > 1 && (
                        <Animated.View
                          entering={ZoomIn.delay(900)}
                          style={[styles.flag, { backgroundColor: colors.accent, borderColor: colors.bg }]}>
                          <Zap size={11} color={colors.onAccent} fill={colors.onAccent} />
                        </Animated.View>
                      )}
                    </View>
                    <AppText numberOfLines={1} style={styles.name}>
                      {name}
                    </AppText>
                    <AppText color="success" style={styles.points}>
                      +{points}
                    </AppText>
                  </Animated.View>
                );
              })}
            </View>
          </>
        ) : (
          <View style={styles.nobody}>
            <Skull size={22} color={colors.danger} />
            <AppText color="textMuted" style={styles.nobodyText}>
              Nobody cracked this one
            </AppText>
          </View>
        )}
        {missed.length > 0 && (
          <View style={styles.missed} accessible accessibilityLabel={`Missed: ${missed.map((p) => p.username).join(', ')}`}>
            <AppText color="textFaint" style={styles.missedLabel}>
              MISSED
            </AppText>
            {missed.map((p) => (
              <View key={p.uid} style={styles.missedWho}>
                <View style={styles.dim}>
                  <DuelAvatar uid={p.uid} name={p.username} size={20} />
                </View>
                <AppText variant="caption" color="textMuted" numberOfLines={1}>
                  {p.username}
                </AppText>
              </View>
            ))}
          </View>
        )}
      </View>

      <Countdown
        deadline={deadline}
        totalMs={DUEL_REVEAL_MS}
        label={`${last ? 'Final results' : 'Standings'} in ${secondsLeft}`}
        style={styles.countdown}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { alignItems: 'center', gap: SPACE[2] },
  title: { alignSelf: 'stretch', paddingVertical: SPACE[2] },
  year: { flexDirection: 'row', alignItems: 'center', gap: SPACE[2] },
  yearText: { fontFamily: FONT.display, fontSize: 21, lineHeight: 24, letterSpacing: 1 },
  outcome: {
    alignSelf: 'stretch',
    alignItems: 'center',
    gap: SPACE[3],
    marginTop: SPACE[4],
    paddingTop: SPACE[5],
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  solvers: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', columnGap: SPACE[6], rowGap: SPACE[4] },
  solver: { alignItems: 'center', gap: 2, maxWidth: 110 },
  ring: { borderRadius: 30, borderWidth: 2, padding: 3, marginBottom: SPACE[1] },
  flag: {
    position: 'absolute',
    top: -4,
    right: -6,
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  name: { fontFamily: FONT.display, fontSize: 19, lineHeight: 21, letterSpacing: 0.6 },
  points: { fontFamily: FONT.display, fontSize: 24, lineHeight: 26 },
  nobody: { flexDirection: 'row', alignItems: 'center', gap: SPACE[2] },
  nobodyText: { fontFamily: FONT.display, fontSize: 24, lineHeight: 28, letterSpacing: 0.6 },
  missed: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center', columnGap: SPACE[3], rowGap: SPACE[2] },
  missedLabel: { fontSize: 10, fontWeight: '600', letterSpacing: 1.5 },
  missedWho: { flexDirection: 'row', alignItems: 'center', gap: 6, maxWidth: 140 },
  dim: { opacity: 0.55 },
  countdown: { marginTop: SPACE[4] },
});

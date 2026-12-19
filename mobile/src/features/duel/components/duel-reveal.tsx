import { StyleSheet, View } from 'react-native';
import Animated, { FadeInDown, ZoomIn } from 'react-native-reanimated';
import type { DuelPlayer, DuelReveal as Reveal } from '@hangman/shared';

import { AppText } from '@/components/app-text';
import { FONT, RADIUS, SPACE, useAppTheme } from '@/theme';
import { DuelAvatar } from './duel-avatar';

interface DuelRevealProps {
  reveal: Reveal;
  rounds: number;
  players: ReadonlyMap<string, DuelPlayer>;
  meUid: string;
  secondsLeft: number;
}

/** After a round: the movie, then who solved it (fastest first) with their points. */
export function DuelReveal({ reveal, rounds, players, meUid, secondsLeft }: DuelRevealProps) {
  const { colors } = useAppTheme();
  const last = reveal.round >= rounds;

  return (
    <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
      <AppText variant="caption" color="textMuted" style={styles.cap}>
        {`ROUND ${reveal.round} OF ${rounds}`}
      </AppText>
      <AppText color="textMuted">The movie was</AppText>
      <Animated.View entering={ZoomIn.duration(400)} accessible accessibilityLiveRegion="polite">
        <AppText color="accent" style={styles.title}>
          {reveal.title}
        </AppText>
        {reveal.year ? (
          <AppText color="textMuted" style={styles.year}>
            ({reveal.year})
          </AppText>
        ) : null}
      </Animated.View>

      {reveal.solvers.length ? (
        <View style={styles.solvers}>
          {reveal.solvers.map((uid, i) => {
            const name = players.get(uid)?.username ?? 'Player';
            const me = uid === meUid;
            return (
              <Animated.View
                key={uid}
                entering={FadeInDown.delay(300 + i * 150).duration(300)}
                accessible
                accessibilityLabel={`${name}${me ? ' (you)' : ''} solved it, plus ${reveal.points[uid] ?? 0}`}
                style={[styles.solver, { backgroundColor: me ? colors.accentSoft : colors.surfaceSunken }]}>
                <DuelAvatar uid={uid} name={name} size={28} />
                <AppText numberOfLines={1} style={styles.name}>
                  {name}
                </AppText>
                <AppText color="success" style={styles.points}>
                  +{reveal.points[uid] ?? 0}
                </AppText>
              </Animated.View>
            );
          })}
        </View>
      ) : (
        <AppText color="textMuted">Nobody got this one.</AppText>
      )}

      <AppText variant="caption" color="textFaint">
        {last ? 'Final results' : 'Standings'} in {secondsLeft}…
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { alignItems: 'center', gap: SPACE[3], padding: SPACE[5], borderWidth: 1, borderRadius: RADIUS.lg },
  cap: { fontWeight: '600', letterSpacing: 1.5 },
  title: { fontFamily: FONT.display, fontSize: 40, lineHeight: 44, letterSpacing: 1, textAlign: 'center' },
  year: { textAlign: 'center' },
  solvers: { alignSelf: 'stretch', gap: SPACE[2] },
  solver: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACE[3],
    paddingVertical: SPACE[2],
    paddingHorizontal: SPACE[3],
    borderRadius: RADIUS.md,
  },
  name: { flex: 1, fontWeight: '600' },
  points: { fontFamily: FONT.display, fontSize: 22, lineHeight: 24 },
});

import { Fragment } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeInLeft, FadeInRight, ZoomIn } from 'react-native-reanimated';
import { tierFor, type DuelPlayer, formatRank } from '@hangman/shared';

import { AppText } from '@/components/app-text';
import { FONT, RADIUS, SPACE, useAppTheme } from '@/theme';
import { DuelAvatar } from './duel-avatar';
import { Fade, Kicker, TierTag } from './duel-ui';

interface DuelSplashProps {
  players: readonly DuelPlayer[];
  rounds: number;
  secondsLeft: number;
  meUid: string;
}

/**
 * Before round 1, a versus screen: one band per fighter, alternating sides, with their solo title and
 * global rank, "VS" between them, then a countdown that punches in every second.
 */
export function DuelSplash({ players, rounds, secondsLeft, meUid }: DuelSplashProps) {
  const { colors } = useAppTheme();
  const fighters = players.filter((p) => p.status !== 'left');

  return (
    <View style={styles.root}>
      <Kicker>{`${rounds} rounds · get ready`}</Kicker>
      <View style={styles.fighters}>
        {fighters.map((p, i) => {
          const me = p.uid === meUid;
          const alt = i % 2 === 1;
          const tier = tierFor(p.roundsWon);
          const rank = p.rank === null ? 'Unranked' : `#${formatRank(p.rank)}`;
          const Enter = alt ? FadeInRight : FadeInLeft;
          return (
            <Fragment key={p.uid}>
              {i > 0 && (
                <Animated.View entering={ZoomIn.delay(i * 200 - 80).duration(420)} style={styles.vsWrap}>
                  <AppText color="accent" importantForAccessibility="no" style={[styles.vs, { textShadowColor: colors.accent }]}>
                    VS
                  </AppText>
                </Animated.View>
              )}
              <Animated.View
                entering={Enter.delay(i * 200).duration(520)}
                accessible
                accessibilityLabel={`${p.username}${me ? ' (you)' : ''}, ${tier.name}, ${p.rank === null ? 'unranked' : `rank ${formatRank(p.rank)}`}`}
                style={[styles.fighter, alt && styles.alt]}>
                <Fade color={me ? colors.accent : colors.surfaceRaised} opacity={me ? 0.18 : 1} reverse={alt} />
                <View style={[styles.ring, { borderColor: me ? colors.accent : colors.borderStrong }]}>
                  <DuelAvatar uid={p.uid} name={p.username} size={54} />
                </View>
                <View style={[styles.info, alt && styles.end]}>
                  <AppText numberOfLines={1} style={[styles.name, alt && styles.right]}>
                    {p.username}
                  </AppText>
                  <TierTag roundsWon={p.roundsWon} align={alt ? 'flex-end' : 'flex-start'} />
                </View>
                <View style={alt ? undefined : styles.end}>
                  <AppText color="textFaint" style={styles.rankLabel}>
                    GLOBAL RANK
                  </AppText>
                  <AppText
                    color={p.rank === null ? 'textFaint' : 'text'}
                    style={[styles.rank, p.rank === null && styles.unranked, !alt && styles.right]}>
                    {rank}
                  </AppText>
                </View>
              </Animated.View>
            </Fragment>
          );
        })}
      </View>
      <View style={[styles.count, { borderColor: colors.accent, backgroundColor: colors.accentSoft }]} accessibilityLiveRegion="polite">
        {/* Keyed by the number, so it punches in again every second. */}
        <Animated.View key={secondsLeft} entering={ZoomIn.duration(350)}>
          <AppText
            color={secondsLeft > 0 ? 'text' : 'accent'}
            maxFontSizeMultiplier={1}
            style={secondsLeft > 0 ? styles.countN : styles.countGo}>
            {secondsLeft > 0 ? secondsLeft : 'Go!'}
          </AppText>
        </Animated.View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, justifyContent: 'center', alignItems: 'center', gap: SPACE[5] },
  fighters: { alignSelf: 'stretch', gap: SPACE[1] },
  fighter: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACE[3],
    paddingVertical: SPACE[2],
    paddingLeft: SPACE[2],
    paddingRight: SPACE[4],
    borderRadius: RADIUS.pill,
    overflow: 'hidden',
  },
  alt: { flexDirection: 'row-reverse', paddingLeft: SPACE[4], paddingRight: SPACE[2] },
  ring: { borderRadius: 31, borderWidth: 2, padding: 2 },
  info: { flex: 1, minWidth: 0, gap: 2 },
  end: { alignItems: 'flex-end' },
  right: { textAlign: 'right' },
  name: { fontFamily: FONT.display, fontSize: 25, lineHeight: 28, letterSpacing: 0.8 },
  rankLabel: { fontSize: 8, lineHeight: 10, fontWeight: '600', letterSpacing: 1.2 },
  rank: { fontFamily: FONT.display, fontSize: 26, lineHeight: 28, fontVariant: ['tabular-nums'] },
  unranked: { fontSize: 17, lineHeight: 22 },
  vsWrap: { alignSelf: 'center' },
  vs: {
    fontFamily: FONT.display,
    fontSize: 28,
    lineHeight: 32,
    letterSpacing: 2,
    fontStyle: 'italic',
    textShadowRadius: 12,
    textShadowOffset: { width: 0, height: 0 },
  },
  count: { width: 100, height: 100, borderRadius: 50, borderWidth: 2, alignItems: 'center', justifyContent: 'center', marginTop: SPACE[2] },
  countN: { fontFamily: FONT.display, fontSize: 56, lineHeight: 60, paddingTop: 4, fontVariant: ['tabular-nums'] },
  countGo: { fontFamily: FONT.display, fontSize: 38, lineHeight: 42, paddingTop: 3 },
});

import { Fragment } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeInLeft, ZoomIn } from 'react-native-reanimated';
import { tierFor, type DuelPlayer } from '@hangman/shared';

import { AppText } from '@/components/app-text';
import { CONTENT_ICONS } from '@/components/content-icons';
import { FONT, RADIUS, SPACE, useAppTheme } from '@/theme';
import { DuelAvatar } from './duel-avatar';

interface DuelSplashProps {
  players: readonly DuelPlayer[];
  rounds: number;
  secondsLeft: number;
  meUid: string;
}

/** Before round 1: every player stacked "A vs B vs C", with their global rank and title. */
export function DuelSplash({ players, rounds, secondsLeft, meUid }: DuelSplashProps) {
  const { colors } = useAppTheme();
  const fighters = players.filter((p) => p.status !== 'left');

  return (
    <View style={styles.root}>
      <AppText variant="caption" color="accent" style={styles.eyebrow}>
        {`${rounds} ROUNDS · GET READY`}
      </AppText>
      <View style={styles.fighters}>
        {fighters.map((p, i) => {
          const tier = tierFor(p.roundsWon);
          const TierIcon = CONTENT_ICONS[tier.icon];
          const rank = p.rank === null ? 'Unranked' : `#${p.rank}`;
          return (
            <Fragment key={p.uid}>
              {i > 0 && (
                <Animated.View entering={ZoomIn.delay(i * 180 - 90).duration(400)} style={styles.vsWrap}>
                  <AppText color="accent" style={styles.vs} importantForAccessibility="no">
                    VS
                  </AppText>
                </Animated.View>
              )}
              <Animated.View
                entering={FadeInLeft.delay(i * 180).duration(500)}
                accessible
                accessibilityLabel={`${p.username}, ${tier.name}, ${rank}`}
                style={[styles.fighter, { backgroundColor: colors.surface, borderColor: p.uid === meUid ? colors.accent : colors.border }]}>
                <DuelAvatar uid={p.uid} name={p.username} size={48} />
                <View style={styles.who}>
                  <AppText variant="heading" numberOfLines={1}>
                    {p.username}
                  </AppText>
                  <View style={styles.title}>
                    <TierIcon size={14} color={colors.accent} />
                    <AppText variant="caption" color="textMuted">
                      {tier.name}
                    </AppText>
                  </View>
                </View>
                <AppText color="textMuted" style={styles.rank}>
                  {rank}
                </AppText>
              </Animated.View>
            </Fragment>
          );
        })}
      </View>
      <AppText accessibilityLiveRegion="polite" style={styles.count}>
        {secondsLeft > 0 ? secondsLeft : 'Go!'}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, justifyContent: 'center', alignItems: 'center', gap: SPACE[4] },
  eyebrow: { fontWeight: '600', letterSpacing: 2.5 },
  fighters: { alignSelf: 'stretch', gap: SPACE[2] },
  fighter: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACE[3],
    paddingVertical: SPACE[3],
    paddingHorizontal: SPACE[4],
    borderWidth: 1,
    borderRadius: RADIUS.lg,
  },
  who: { flex: 1, minWidth: 0 },
  title: { flexDirection: 'row', alignItems: 'center', gap: SPACE[1] },
  rank: { fontFamily: FONT.display, fontSize: 22, lineHeight: 26 },
  vsWrap: { alignSelf: 'center' },
  vs: { fontFamily: FONT.display, fontSize: 26, lineHeight: 30, letterSpacing: 2.5 },
  count: { fontFamily: FONT.display, fontSize: 56, lineHeight: 60, marginTop: SPACE[2], fontVariant: ['tabular-nums'] },
});

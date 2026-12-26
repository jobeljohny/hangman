import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import { tierClimb } from '@hangman/shared';

import { AppText } from '@/components/app-text';
import { CONTENT_ICONS } from '@/components/content-icons';
import { FONT, RADIUS, SPACE, useAppTheme } from '@/theme';

/** A full bar takes this long to fill; shorter legs are quicker, but never under the minimum. */
const FULL_MS = 1_400;
const MIN_MS = 450;
const START_DELAY_MS = 250;
/** Pause on a full bar before it starts over under the new title. */
const LEVEL_UP_PAUSE_MS = 450;

/**
 * The player's title and the bar towards the next one (the home screen's rank strip), filling from
 * `fromWins` to `toWins` total rounds won. Passing a title fills the bar, then carries on under the
 * new one. The web's result dialog has the same bar.
 */
export function TitleClimb({ fromWins, toWins }: { fromWins: number; toWins: number }) {
  const { colors } = useAppTheme();
  const steps = tierClimb(fromWins, toWins);
  const [index, setIndex] = useState(0);
  const step = steps[Math.min(index, steps.length - 1)]!;
  const fill = useSharedValue(steps[0]!.from);
  const { from, to } = step;
  const last = index >= steps.length - 1;

  useEffect(() => {
    const delay = index === 0 ? START_DELAY_MS : 0;
    const duration = Math.max(MIN_MS, (to - from) * FULL_MS);
    fill.value = from;
    fill.value = withDelay(delay, withTiming(to, { duration, easing: Easing.out(Easing.cubic) }));
    if (last) return;
    const t = setTimeout(() => setIndex((i) => i + 1), delay + duration + LEVEL_UP_PAUSE_MS);
    return () => clearTimeout(t);
  }, [index, from, to, last, fill]);

  const fillStyle = useAnimatedStyle(() => ({ width: `${fill.value * 100}%` }));
  const gained = toWins - fromWins;
  const leveledUp = index > 0;
  const final = steps[steps.length - 1]!;
  const toNext = final.next ? final.next.min - toWins : 0;
  const Icon = CONTENT_ICONS[step.tier.icon];

  return (
    <View
      style={styles.root}
      accessible
      accessibilityLabel={
        `Title: ${final.tier.name}${steps.length > 1 ? ', new' : ''}. ` +
        (final.next ? `${toNext} ${toNext === 1 ? 'win' : 'wins'} to ${final.next.name}.` : 'Top title reached.') +
        (gained > 0 ? ` ${gained} ${gained === 1 ? 'win' : 'wins'} this game.` : '')
      }>
      <View style={styles.row}>
        <Icon size={18} color={colors.accent} />
        <AppText color="accent" style={styles.tier}>
          {step.tier.name.toUpperCase()}
        </AppText>
        {leveledUp && <NewTitle />}
        <View style={styles.spacer} />
        {step.next && (
          <AppText color="textFaint" style={styles.tier}>
            {step.next.name.toUpperCase()}
          </AppText>
        )}
      </View>
      <View style={[styles.track, { backgroundColor: colors.surfaceSunken }]}>
        <Animated.View style={[styles.fill, { backgroundColor: colors.accent }, fillStyle]} />
      </View>
      <View style={styles.row}>
        <AppText variant="caption" color={gained > 0 ? 'text' : 'textFaint'}>
          {gained > 0 ? `+${gained} ${gained === 1 ? 'win' : 'wins'} this game` : 'No wins this game'}
        </AppText>
        <View style={styles.spacer} />
        {/* The count is for the title it ends on: shown once the bar gets there. */}
        {last && (
          <AppText variant="caption" color="textFaint">
            {final.next ? `${toNext} to go` : 'Top title reached'}
          </AppText>
        )}
      </View>
    </View>
  );
}

/** "New" tag beside a title just earned: pops in. */
function NewTitle() {
  const scale = useSharedValue(0.4);
  useEffect(() => {
    scale.value = withTiming(1, { duration: 350, easing: Easing.out(Easing.back(2.5)) });
  }, [scale]);
  const popStyle = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  return (
    <Animated.View style={popStyle}>
      <AppText color="success" style={styles.newTag}>
        NEW!
      </AppText>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  root: { alignSelf: 'stretch', gap: SPACE[2] },
  row: { flexDirection: 'row', alignItems: 'center', gap: SPACE[2] },
  spacer: { flex: 1 },
  tier: { fontFamily: FONT.display, fontSize: 18, lineHeight: 22, letterSpacing: 1.4, paddingTop: 2 },
  newTag: { fontFamily: FONT.display, fontSize: 14, lineHeight: 18, letterSpacing: 1.2, paddingTop: 2 },
  track: { height: 8, borderRadius: RADIUS.pill, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: RADIUS.pill },
});

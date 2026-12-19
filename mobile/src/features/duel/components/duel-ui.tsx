import { DoorOpen } from 'lucide-react-native';
import { useEffect, useId } from 'react';
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { tierFor } from '@hangman/shared';

import { AppText } from '@/components/app-text';
import { CONTENT_ICONS } from '@/components/content-icons';
import { RADIUS, SPACE, useAppTheme } from '@/theme';

/** Podium colours, as on the leaderboard. */
export const MEDALS: Record<number, string> = { 1: '#f5c542', 2: '#c4c9d1', 3: '#d08a52' };

/** Small tracked caps label in accent (the web's eyebrow / kicker). */
export function Kicker({ children, color = 'accent' }: { children: string; color?: 'accent' | 'textMuted' | 'textFaint' }) {
  return (
    <AppText variant="caption" color={color} maxFontSizeMultiplier={1.2} style={styles.kicker}>
      {children.toUpperCase()}
    </AppText>
  );
}

/** The player's solo title: tier icon in accent + tracked caps name. */
export function TierTag({ roundsWon, align = 'flex-start' }: { roundsWon: number; align?: 'flex-start' | 'flex-end' | 'center' }) {
  const { colors } = useAppTheme();
  const tier = tierFor(roundsWon);
  const Icon = CONTENT_ICONS[tier.icon];
  return (
    <View style={[styles.tier, { alignSelf: align }]}>
      <Icon size={12} color={colors.accent} />
      <AppText color="textMuted" numberOfLines={1} maxFontSizeMultiplier={1.2} style={styles.tierText}>
        {tier.name.toUpperCase()}
      </AppText>
    </View>
  );
}

export function YouTag() {
  const { colors } = useAppTheme();
  return (
    <View style={[styles.you, { backgroundColor: colors.accent }]}>
      <AppText color="onAccent" maxFontSizeMultiplier={1} style={styles.youText}>
        YOU
      </AppText>
    </View>
  );
}

/** A colour band fading to transparent (from the left, or from the right with `reverse`). Absolute fill. */
export function Fade({ color, reverse = false, opacity = 1 }: { color: string; reverse?: boolean; opacity?: number }) {
  const id = useId().replace(/:/g, '');
  return (
    <Svg style={StyleSheet.absoluteFill} pointerEvents="none">
      <Defs>
        <LinearGradient id={id} x1={reverse ? '1' : '0'} y1="0" x2={reverse ? '0' : '1'} y2="0">
          <Stop offset="0" stopColor={color} stopOpacity={opacity} />
          <Stop offset="0.85" stopColor={color} stopOpacity={0} />
        </LinearGradient>
      </Defs>
      <Rect width="100%" height="100%" fill={`url(#${id})`} />
    </Svg>
  );
}

/** Round, icon-only leave button (top-left in a duel). */
export function LeaveButton({ onPress }: { onPress: () => void }) {
  const { colors } = useAppTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Leave duel"
      hitSlop={8}
      onPress={onPress}
      style={({ pressed }) => [
        styles.leave,
        { borderColor: pressed ? colors.danger : colors.border, backgroundColor: pressed ? colors.dangerSoft : 'transparent' },
      ]}>
      <DoorOpen size={17} color={colors.textMuted} />
    </Pressable>
  );
}

/** Rounds as pips; the first `done` are filled. */
export function RoundPips({ rounds, done }: { rounds: number; done: number }) {
  const { colors } = useAppTheme();
  return (
    <View style={styles.pips} accessible accessibilityLabel={`Round ${Math.max(done, 1)} of ${rounds}`}>
      {Array.from({ length: rounds }, (_, i) => (
        <View
          key={i}
          style={[
            styles.pip,
            i < done
              ? { backgroundColor: colors.accent }
              : { backgroundColor: colors.surfaceRaised, borderColor: colors.border, borderWidth: 1 },
          ]}
        />
      ))}
    </View>
  );
}

/** Between screens: leave on the left, round pips on the right. */
export function DuelTopBar({ rounds, done, onLeave }: { rounds: number; done: number; onLeave: () => void }) {
  return (
    <View style={styles.topbar}>
      <LeaveButton onPress={onLeave} />
      <RoundPips rounds={rounds} done={done} />
    </View>
  );
}

/**
 * A thin bar over a muted caption, draining to empty exactly at `deadline` (local epoch ms): one
 * continuous animation from the share left, so it ends empty as the phase ends.
 */
export function Countdown({
  deadline,
  totalMs,
  label,
  style,
}: {
  deadline: number | null;
  totalMs: number;
  label: string;
  style?: StyleProp<ViewStyle>;
}) {
  const { colors } = useAppTheme();
  const width = useSharedValue(0);
  useEffect(() => {
    const ms = deadline === null ? 0 : Math.max(0, deadline - Date.now());
    width.value = Math.min(1, ms / totalMs);
    width.value = withTiming(0, { duration: ms, easing: Easing.linear });
  }, [deadline, totalMs, width]);
  const fill = useAnimatedStyle(() => ({ width: `${width.value * 100}%` }));
  return (
    <View style={[styles.countdown, style]}>
      <View style={[styles.track, { backgroundColor: colors.surfaceRaised }]}>
        <Animated.View style={[styles.fill, { backgroundColor: colors.accent }, fill]} />
      </View>
      <AppText variant="caption" color="textMuted">
        {label}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  kicker: { fontWeight: '600', letterSpacing: 2.5, fontSize: 11 },
  tier: { flexDirection: 'row', alignItems: 'center', gap: 5, maxWidth: '100%' },
  tierText: { fontSize: 10, lineHeight: 13, fontWeight: '600', letterSpacing: 1.3, flexShrink: 1 },
  you: { paddingHorizontal: 7, borderRadius: RADIUS.pill },
  youText: { fontSize: 9, lineHeight: 14, fontWeight: '700', letterSpacing: 0.6 },
  leave: { width: 38, height: 38, borderRadius: 19, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  pips: { flexDirection: 'row', gap: 6 },
  pip: { width: 20, height: 5, borderRadius: RADIUS.pill },
  topbar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', alignSelf: 'stretch' },
  countdown: { alignSelf: 'center', width: 200, alignItems: 'center', gap: SPACE[2] },
  track: { alignSelf: 'stretch', height: 3, borderRadius: RADIUS.pill, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: RADIUS.pill },
});

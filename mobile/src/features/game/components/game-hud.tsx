import { useEffect, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

import { AppText } from '@/components/app-text';
import { FONT, RADIUS, SPACE, useAppTheme } from '@/theme';

interface GameHudProps {
  round: number;
  /** Duels: total rounds, shown as "round/rounds". */
  rounds?: number;
  score: number;
  secondsLeft: number;
  totalSeconds: number;
  /** Shown before the round counter (duels: the leave button). */
  leading?: ReactNode;
}

const LOW_SECONDS = 10;

/** Round, countdown and score, with a time bar that fades from green to red (as on the web). */
export function GameHud({ round, rounds, score, secondsLeft, totalSeconds, leading }: GameHudProps) {
  const { colors } = useAppTheme();
  const fraction = totalSeconds > 0 ? secondsLeft / totalSeconds : 0;
  const low = secondsLeft <= LOW_SECONDS;

  const width = useSharedValue(fraction);
  useEffect(() => {
    width.value = withTiming(fraction, { duration: 300, easing: Easing.linear });
  }, [fraction, width]);
  const fillStyle = useAnimatedStyle(() => ({ width: `${width.value * 100}%` }));

  const pulse = useSharedValue(1);
  useEffect(() => {
    if (low && secondsLeft > 0) {
      pulse.value = withRepeat(withSequence(withTiming(0.55, { duration: 500 }), withTiming(1, { duration: 500 })), -1);
    } else {
      cancelAnimation(pulse);
      pulse.value = 1;
    }
  }, [low, secondsLeft, pulse]);
  const clockStyle = useAnimatedStyle(() => ({ opacity: pulse.value }));

  const clock = `${Math.floor(secondsLeft / 60)}:${String(secondsLeft % 60).padStart(2, '0')}`;
  const hue = Math.round(140 * fraction);

  return (
    <View>
      <View style={styles.stats}>
        <View style={styles.start}>
          {leading}
          <Stat label="Round" value={rounds ? `${round}/${rounds}` : round} />
        </View>
        <Animated.Text
          accessibilityRole="timer"
          accessibilityLabel={`${secondsLeft} seconds left`}
          maxFontSizeMultiplier={1.2}
          style={[styles.clock, { color: low ? colors.danger : colors.text }, clockStyle]}>
          {clock}
        </Animated.Text>
        <Stat label="Score" value={score} end />
      </View>
      <View style={[styles.track, { backgroundColor: colors.surfaceRaised }]}>
        <Animated.View style={[styles.fill, { backgroundColor: `hsl(${hue}, 75%, 50%)` }, fillStyle]} />
      </View>
    </View>
  );
}

function Stat({ label, value, end }: { label: string; value: number | string; end?: boolean }) {
  return (
    <View style={end && styles.end} accessible accessibilityLabel={`${label} ${value}`}>
      <AppText variant="caption" color="textMuted" style={styles.label}>
        {label.toUpperCase()}
      </AppText>
      <AppText variant="title" style={styles.value}>
        {value}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  stats: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', marginBottom: SPACE[2] },
  start: { flexDirection: 'row', alignItems: 'center', gap: SPACE[3] },
  end: { alignItems: 'flex-end' },
  label: { fontWeight: '600', letterSpacing: 1.5, fontSize: 11 },
  value: { fontSize: 26, lineHeight: 28, fontVariant: ['tabular-nums'] },
  clock: { fontFamily: FONT.display, fontSize: 34, lineHeight: 36, letterSpacing: 1.5, fontVariant: ['tabular-nums'] },
  track: { height: 6, borderRadius: RADIUS.pill, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: RADIUS.pill },
});

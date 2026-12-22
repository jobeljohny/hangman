import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  cancelAnimation,
  interpolate,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withTiming,
  type EasingFunctionFactory,
} from 'react-native-reanimated';
import Svg, { Circle, G, Path } from 'react-native-svg';
import { DUEL_FIGHTERS_ART as ART, DUEL_FIGHTERS_MOTION as MOTION, DUEL_FIGHTERS_RIVAL_TRANSFORM } from '@hangman/shared';

import { useAppTheme } from '@/theme';

const W = 200;
const H = (W * ART.height) / ART.width;

const CLASH_AT = MOTION.clash.map(([t]) => t);
const CLASH_DEG = MOTION.clash.map(([, deg]) => deg);
const SPARK_AT = MOTION.spark.map(([t]) => t);
const SPARK_OPACITY = MOTION.spark.map(([, opacity]) => opacity);
const SPARK_SCALE = MOTION.spark.map(([, , scale]) => scale);

/** Eased 0 → 1 once per cycle, forever (like the web's whole-iteration easing). */
const cycle = (easing: EasingFunctionFactory, delayMs = 0) =>
  withDelay(delayMs, withRepeat(withTiming(1, { duration: MOTION.cycleMs, easing }), -1, false));

/** A viewBox point as a layout-px transform origin. */
const origin = (x: number, y: number): [number, number, number] => [(x / ART.width) * W, (y / ART.height) * H, 0];

/**
 * Two stick figures crossing swords (decorative): the web's `app-duel-fighters`, drawn from the same
 * shared geometry and timing. Each moving part is its own layer, rotated or scaled around its pivot.
 * The animated styles only interpolate shared values, so nothing in them calls back into JS.
 */
export function DuelFighters() {
  const { colors } = useAppTheme();
  const reduceMotion = useReducedMotion();
  const you = useSharedValue(0);
  const rival = useSharedValue(0);
  const spark = useSharedValue(0);

  useEffect(() => {
    if (reduceMotion) return;
    const clash = Easing.bezier(...MOTION.clashEasing);
    you.value = cycle(clash);
    // The rival trades blows half a cycle later (resting at the start pose until then).
    rival.value = cycle(clash, MOTION.cycleMs / 2);
    spark.value = cycle(Easing.bezier(...MOTION.sparkEasing));
    return () => [you, rival, spark].forEach(cancelAnimation);
  }, [reduceMotion, you, rival, spark]);

  const youArm = useAnimatedStyle(() => ({
    transform: [{ rotate: `${interpolate(you.value, CLASH_AT, CLASH_DEG)}deg` }],
  }));
  // Mirrored: the same local angle turns the other way on screen.
  const rivalArm = useAnimatedStyle(() => ({
    transform: [{ rotate: `${-interpolate(rival.value, CLASH_AT, CLASH_DEG)}deg` }],
  }));
  const sparkStyle = useAnimatedStyle(() => ({
    opacity: interpolate(spark.value, SPARK_AT, SPARK_OPACITY),
    transform: [{ scale: interpolate(spark.value, SPARK_AT, SPARK_SCALE) }],
  }));

  const viewBox = `0 0 ${ART.width} ${ART.height}`;
  const line = { fill: 'none', strokeWidth: ART.strokeWidth, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  const figure = (color: string) => (
    <>
      <Circle cx={ART.head.cx} cy={ART.head.cy} r={ART.head.r} stroke={color} {...line} />
      <Path d={ART.body} stroke={color} {...line} />
    </>
  );
  const arm = (color: string) => (
    <>
      <Path d={ART.arm} stroke={color} {...line} />
      <Path d={ART.sword} stroke={color} {...line} strokeWidth={ART.swordStrokeWidth} />
    </>
  );

  return (
    <View style={styles.wrap} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Svg width={W} height={H} viewBox={viewBox} style={StyleSheet.absoluteFill}>
        <Path d={ART.ground} stroke={colors.textFaint} {...line} />
        {figure(colors.accent)}
        <G transform={DUEL_FIGHTERS_RIVAL_TRANSFORM}>{figure(colors.textFaint)}</G>
      </Svg>
      <Animated.View style={[StyleSheet.absoluteFill, styles.rivalPivot, rivalArm]}>
        <Svg width={W} height={H} viewBox={viewBox}>
          <G transform={DUEL_FIGHTERS_RIVAL_TRANSFORM}>{arm(colors.textFaint)}</G>
        </Svg>
      </Animated.View>
      <Animated.View style={[StyleSheet.absoluteFill, styles.youPivot, youArm]}>
        <Svg width={W} height={H} viewBox={viewBox}>
          {arm(colors.accent)}
        </Svg>
      </Animated.View>
      <Animated.View style={[StyleSheet.absoluteFill, styles.sparkPivot, sparkStyle]}>
        <Svg width={W} height={H} viewBox={viewBox}>
          <Path d={ART.spark} stroke={colors.accentStrong} {...line} strokeWidth={ART.sparkStrokeWidth} />
        </Svg>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { width: W, height: H, alignSelf: 'center' },
  youPivot: { transformOrigin: origin(ART.shoulder.x, ART.shoulder.y) },
  rivalPivot: { transformOrigin: origin(ART.width - ART.shoulder.x, ART.shoulder.y) },
  sparkPivot: { transformOrigin: origin(ART.sparkCenter.x, ART.sparkCenter.y) },
});

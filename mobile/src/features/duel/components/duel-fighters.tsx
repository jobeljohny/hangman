import { useEffect } from 'react';
import { AccessibilityInfo, StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  cancelAnimation,
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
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
const clashEase = Easing.bezierFn(...MOTION.clashEasing);
const sparkEase = Easing.bezierFn(...MOTION.sparkEasing);

/** Layout-px offset of a viewBox point from the centre of the drawing (the default transform origin). */
const fromCentre = (x: number, y: number) => ({ x: (x / ART.width) * W - W / 2, y: (y / ART.height) * H - H / 2 });
const YOU_PIVOT = fromCentre(ART.shoulder.x, ART.shoulder.y);
const RIVAL_PIVOT = fromCentre(ART.width - ART.shoulder.x, ART.shoulder.y);
const SPARK_PIVOT = fromCentre(ART.sparkCenter.x, ART.sparkCenter.y);

/** Called from the animated styles below, so it must be a worklet to run on the UI thread. */
function around(p: { x: number; y: number }, t: { rotate: string } | { scale: number }) {
  'worklet';
  return [{ translateX: p.x }, { translateY: p.y }, t, { translateX: -p.x }, { translateY: -p.y }];
}

/**
 * Two stick figures crossing swords (decorative): the web's `app-duel-fighters`, drawn from the same
 * shared geometry and timing. Each moving part is its own layer, rotated or scaled around its pivot.
 */
export function DuelFighters() {
  const { colors } = useAppTheme();
  // Linear 0 → 1 per cycle; each part applies the shared easing and keyframes itself.
  const t = useSharedValue(0);

  useEffect(() => {
    let active = true;
    void AccessibilityInfo.isReduceMotionEnabled().then((reduce) => {
      if (!active || reduce) return;
      t.value = withRepeat(withTiming(1, { duration: MOTION.cycleMs, easing: Easing.linear }), -1, false);
    });
    return () => {
      active = false;
      cancelAnimation(t);
    };
  }, [t]);

  const youArm = useAnimatedStyle(() => {
    const deg = interpolate(clashEase(t.value), CLASH_AT, CLASH_DEG);
    return { transform: around(YOU_PIVOT, { rotate: `${deg}deg` }) };
  });
  // Half a cycle behind, and mirrored: the same local angle turns the other way on screen.
  const rivalArm = useAnimatedStyle(() => {
    const deg = interpolate(clashEase((t.value + 0.5) % 1), CLASH_AT, CLASH_DEG);
    return { transform: around(RIVAL_PIVOT, { rotate: `${-deg}deg` }) };
  });
  const spark = useAnimatedStyle(() => {
    const p = sparkEase(t.value);
    return {
      opacity: interpolate(p, SPARK_AT, SPARK_OPACITY),
      transform: around(SPARK_PIVOT, { scale: interpolate(p, SPARK_AT, SPARK_SCALE) }),
    };
  });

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
      <Animated.View style={[StyleSheet.absoluteFill, rivalArm]}>
        <Svg width={W} height={H} viewBox={viewBox}>
          <G transform={DUEL_FIGHTERS_RIVAL_TRANSFORM}>{arm(colors.textFaint)}</G>
        </Svg>
      </Animated.View>
      <Animated.View style={[StyleSheet.absoluteFill, youArm]}>
        <Svg width={W} height={H} viewBox={viewBox}>
          {arm(colors.accent)}
        </Svg>
      </Animated.View>
      <Animated.View style={[StyleSheet.absoluteFill, spark, styles.sparkStart]}>
        <Svg width={W} height={H} viewBox={viewBox}>
          <Path d={ART.spark} stroke={colors.accentStrong} {...line} strokeWidth={ART.sparkStrokeWidth} />
        </Svg>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { width: W, height: H, alignSelf: 'center' },
  // Hidden until the loop starts (and for reduced motion).
  sparkStart: { opacity: 0 },
});

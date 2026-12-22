import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  cancelAnimation,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle, Path } from 'react-native-svg';

import { useAppTheme } from '@/theme';

const W = 140;
const H = (W * 230) / 200;
/** Pivot of the swing: the rope's top, in the 200x230 viewBox. */
const PIVOT = { x: 150, y: 48 };

/** Decorative gallows with a gently swinging figure (same artwork as the web title screen). */
export function Gallows() {
  const { colors } = useAppTheme();
  const reduceMotion = useReducedMotion();
  const angle = useSharedValue(-4);

  useEffect(() => {
    if (reduceMotion) return;
    angle.value = withRepeat(withTiming(4, { duration: 4200, easing: Easing.inOut(Easing.sin) }), -1, true);
    return () => cancelAnimation(angle);
  }, [reduceMotion, angle]);

  const swing = useAnimatedStyle(() => ({ transform: [{ rotate: `${angle.value}deg` }] }));

  const stroke = { strokeWidth: 6, strokeLinecap: 'round' as const, fill: 'none' };
  return (
    <View style={styles.wrap} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Svg width={W} height={H} viewBox="0 0 200 230" style={StyleSheet.absoluteFill}>
        <Path d="M20 215h110M50 215V20h100v28" stroke={colors.textFaint} {...stroke} />
      </Svg>
      <Animated.View style={[StyleSheet.absoluteFill, styles.pivot, swing]}>
        <Svg width={W} height={H} viewBox="0 0 200 230">
          <Circle cx={150} cy={72} r={24} stroke={colors.accent} {...stroke} />
          <Path d="M150 96v62M150 112l-30 24M150 112l30 24M150 158l-26 40M150 158l26 40" stroke={colors.accent} {...stroke} />
          <Path d="M141 68l6 6m0-6l-6 6M153 68l6 6m0-6l-6 6" stroke={colors.accent} {...stroke} strokeWidth={3} />
        </Svg>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { width: W, height: H, alignSelf: 'center' },
  // Swing around the rope's top (layout px).
  pivot: { transformOrigin: [(PIVOT.x / 200) * W, (PIVOT.y / 230) * H, 0] },
});

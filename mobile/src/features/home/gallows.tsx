import { useEffect } from 'react';
import { AccessibilityInfo, StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import Svg, { Circle, Path } from 'react-native-svg';

import { useAppTheme } from '@/theme';

const W = 140;
const H = (W * 230) / 200;
/** Pivot of the swing: the rope's top, in the 200x230 viewBox. */
const PIVOT = { x: 150, y: 48 };

/** Decorative gallows with a gently swinging figure (same artwork as the web title screen). */
export function Gallows() {
  const { colors } = useAppTheme();
  const angle = useSharedValue(-4);

  useEffect(() => {
    let active = true;
    void AccessibilityInfo.isReduceMotionEnabled().then((reduce) => {
      if (!active || reduce) return;
      angle.value = withRepeat(withTiming(4, { duration: 4200, easing: Easing.inOut(Easing.sin) }), -1, true);
    });
    return () => {
      active = false;
    };
  }, [angle]);

  // Rotate around the rope's top: translate to the pivot, rotate, translate back (all in layout px).
  const swing = useAnimatedStyle(() => {
    const px = (PIVOT.x / 200) * W - W / 2;
    const py = (PIVOT.y / 230) * H - H / 2;
    return {
      transform: [{ translateX: px }, { translateY: py }, { rotate: `${angle.value}deg` }, { translateX: -px }, { translateY: -py }],
    };
  });

  const stroke = { strokeWidth: 6, strokeLinecap: 'round' as const, fill: 'none' };
  return (
    <View style={styles.wrap} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Svg width={W} height={H} viewBox="0 0 200 230" style={StyleSheet.absoluteFill}>
        <Path d="M20 215h110M50 215V20h100v28" stroke={colors.textFaint} {...stroke} />
      </Svg>
      <Animated.View style={[StyleSheet.absoluteFill, swing]}>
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
});

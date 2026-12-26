import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  interpolate,
  interpolateColor,
  useAnimatedProps,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';
import { GALLOWS_ART as ART, gallowsPartsShown, gallowsSwinging, type GallowsPart } from '@hangman/shared';

import { useAppTheme } from '@/theme';

const AnimatedPath = Animated.createAnimatedComponent(Path);
const VIEW_BOX = `0 0 ${ART.width} ${ART.height}`;
const DRAW_MS = 500;
const LOST_MS = 400;
/** Back to still when a new round resets a swinging figure. */
const SETTLE_MS = 300;
const easeOut = Easing.out(Easing.cubic);

/**
 * The gallows (same art as the web figure). Each wrong guess draws in the next body part like a pen
 * stroke. On the last life the figure starts swinging on the rope, and keeps swinging once the round
 * is lost, when it and the rope turn red and it gets X eyes. Only stroke offsets, colours and one
 * view rotation animate, all on the UI thread.
 */
export function HangmanFigure({ wrong, max, size = 130 }: { wrong: number; max: number; size?: number }) {
  const { colors } = useAppTheme();
  const shown = gallowsPartsShown(wrong, max);
  const dead = wrong >= max;
  const swinging = gallowsSwinging(wrong, max);
  const reduceMotion = useReducedMotion();
  const height = (size * ART.height) / ART.width;
  const scale = size / ART.width;

  // 0 while playing, 1 once lost: drives the colour and the eyes.
  const lost = useSharedValue(dead ? 1 : 0);
  useEffect(() => {
    lost.value = withTiming(dead ? 1 : 0, { duration: LOST_MS, easing: easeOut });
  }, [dead, lost]);

  // Out from still to one side, then side to side, like a pendulum.
  const angle = useSharedValue(0);
  useEffect(() => {
    if (!swinging || reduceMotion) {
      angle.value = withTiming(0, { duration: SETTLE_MS, easing: easeOut });
      return;
    }
    const { deg, ms } = ART.swing;
    angle.value = withSequence(
      withTiming(deg, { duration: ms / 4, easing: Easing.out(Easing.sin) }),
      withRepeat(withTiming(-deg, { duration: ms / 2, easing: Easing.inOut(Easing.sin) }), -1, true),
    );
    return () => cancelAnimation(angle);
  }, [swinging, reduceMotion, angle]);
  const swingStyle = useAnimatedStyle(() => ({ transform: [{ rotate: `${angle.value}deg` }] }));
  const ropeProps = useAnimatedProps(() => ({
    stroke: interpolateColor(lost.value, [0, 1], [colors.accent, colors.danger]),
  }));
  const eyesProps = useAnimatedProps(() => ({ opacity: interpolate(lost.value, [0.3, 0.8], [0, 1], 'clamp') }));

  return (
    <View
      style={{ width: size, height }}
      accessible
      accessibilityRole="image"
      accessibilityLabel={`${max - wrong} of ${max} lives left`}>
      {/* The rope and figure sit on their own layer so the swing is a plain view rotation about the knot. */}
      <Animated.View
        style={[StyleSheet.absoluteFill, { transformOrigin: [ART.pivot.x * scale, ART.pivot.y * scale, 0] }, swingStyle]}>
        <Svg width={size} height={height} viewBox={VIEW_BOX} fill="none" strokeLinecap="round" strokeLinejoin="round">
          <AnimatedPath d={ART.rope.d} strokeWidth={ART.rope.strokeWidth} animatedProps={ropeProps} />
          {ART.parts.map((part, i) => (
            <Part key={i} part={part} on={shown > i} lost={lost} ink={colors.text} danger={colors.danger} />
          ))}
          <AnimatedPath
            d={ART.eyes.d}
            stroke={colors.danger}
            strokeWidth={ART.eyes.strokeWidth}
            animatedProps={eyesProps}
          />
        </Svg>
      </Animated.View>
      {/* The stand goes on top, so the rope seems to come out from under the beam. */}
      <Svg
        style={StyleSheet.absoluteFill}
        width={size}
        height={height}
        viewBox={VIEW_BOX}
        fill="none"
        strokeLinecap="round"
        strokeLinejoin="round">
        <Path d={ART.frame.d} stroke={colors.textFaint} strokeWidth={ART.frame.strokeWidth} />
      </Svg>
    </View>
  );
}

/** A body part, drawn in along its length. Hidden while undrawn, or its round cap would show a dot. */
function Part({
  part,
  on,
  lost,
  ink,
  danger,
}: {
  part: GallowsPart;
  on: boolean;
  lost: SharedValue<number>;
  ink: string;
  danger: string;
}) {
  const drawn = useSharedValue(on ? 1 : 0);
  useEffect(() => {
    drawn.value = withTiming(on ? 1 : 0, { duration: DRAW_MS, easing: easeOut });
  }, [on, drawn]);
  const { length } = part;
  const animatedProps = useAnimatedProps(() => ({
    strokeDashoffset: length * (1 - drawn.value),
    opacity: Math.min(1, drawn.value * 10),
    stroke: interpolateColor(lost.value, [0, 1], [ink, danger]),
  }));

  return (
    <AnimatedPath
      d={part.d}
      strokeWidth={ART.bodyStrokeWidth}
      strokeDasharray={[length, length * 2]}
      animatedProps={animatedProps}
    />
  );
}

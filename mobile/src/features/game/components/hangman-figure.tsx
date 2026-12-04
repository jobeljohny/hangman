import { useEffect } from 'react';
import Animated, { useAnimatedProps, useSharedValue, withTiming } from 'react-native-reanimated';
import Svg, { Circle, G, Path } from 'react-native-svg';

import { useAppTheme } from '@/theme';

const AnimatedPath = Animated.createAnimatedComponent(Path);
const AnimatedCircle = Animated.createAnimatedComponent(Circle);

/** Body parts in drawing order (same geometry as the web figure). */
const PARTS = [
  { kind: 'circle' as const },
  { kind: 'path' as const, d: 'M150 96v62' },
  { kind: 'path' as const, d: 'M150 112l-30 24' },
  { kind: 'path' as const, d: 'M150 112l30 24' },
  { kind: 'path' as const, d: 'M150 158l-26 40' },
  { kind: 'path' as const, d: 'M150 158l26 40' },
];

/** The gallows; each wrong guess fades in the next body part. Turns red when the round is lost. */
export function HangmanFigure({ wrong, max, size = 130 }: { wrong: number; max: number; size?: number }) {
  const { colors } = useAppTheme();
  const shown = Math.min(PARTS.length, Math.round((wrong / Math.max(1, max)) * PARTS.length));
  const dead = wrong >= max;
  const bodyColor = dead ? colors.danger : colors.text;

  return (
    <Svg
      width={size}
      height={(size * 230) / 200}
      viewBox="0 0 200 230"
      fill="none"
      strokeLinecap="round"
      strokeWidth={6}
      accessibilityRole="image"
      accessibilityLabel={`${max - wrong} of ${max} lives left`}>
      <G stroke={colors.textFaint}>
        <Path d="M20 215h110M50 215V20h100v28" />
      </G>
      <G stroke={bodyColor}>
        {PARTS.map((part, i) => (
          <Part key={i} on={shown > i} part={part} />
        ))}
      </G>
    </Svg>
  );
}

function Part({ on, part }: { on: boolean; part: (typeof PARTS)[number] }) {
  const opacity = useSharedValue(on ? 1 : 0);
  useEffect(() => {
    opacity.value = withTiming(on ? 1 : 0, { duration: 300 });
  }, [on, opacity]);
  const animatedProps = useAnimatedProps(() => ({ opacity: opacity.value }));

  return part.kind === 'circle' ? (
    <AnimatedCircle cx={150} cy={72} r={24} animatedProps={animatedProps} />
  ) : (
    <AnimatedPath d={part.d} animatedProps={animatedProps} />
  );
}

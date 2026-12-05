import { useEffect, useState } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

const COLORS = ['#f5c518', '#ff5d73', '#4cc9a4', '#5b8def', '#c77dff', '#ff9f43'];
const COUNT = 28;

interface Piece {
  left: number;
  duration: number;
  drift: number;
  spin: number;
  size: number;
  color: string;
  round: boolean;
}

/** One burst of falling confetti (same recipe as the web result dialog). Non-interactive. */
export function Confetti() {
  const [pieces] = useState<Piece[]>(() =>
    Array.from({ length: COUNT }, (_, i) => ({
      left: Math.random() * 100,
      duration: 3500 + Math.random() * 2000,
      drift: (Math.random() - 0.5) * 120,
      spin: 120 + Math.random() * 240,
      size: 6 + Math.random() * 8,
      color: COLORS[i % COLORS.length]!,
      round: i % 3 === 0,
    })),
  );
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {pieces.map((p, i) => (
        <ConfettiPiece key={i} piece={p} />
      ))}
    </View>
  );
}

function ConfettiPiece({ piece }: { piece: Piece }) {
  const { height } = useWindowDimensions();
  const progress = useSharedValue(0);
  useEffect(() => {
    progress.value = withTiming(1, { duration: piece.duration, easing: Easing.in(Easing.quad) });
  }, [piece, progress]);

  const style = useAnimatedStyle(() => ({
    opacity: 1 - progress.value * 0.8,
    transform: [
      { translateY: -40 + progress.value * (height + 80) },
      { translateX: progress.value * piece.drift },
      { rotate: `${progress.value * piece.spin}deg` },
    ],
  }));

  return (
    <Animated.View
      style={[
        styles.piece,
        {
          left: `${piece.left}%`,
          width: piece.size,
          height: piece.round ? piece.size : piece.size * 1.6,
          borderRadius: piece.round ? piece.size / 2 : 2,
          backgroundColor: piece.color,
        },
        style,
      ]}
    />
  );
}

const styles = StyleSheet.create({
  piece: { position: 'absolute', top: 0 },
});

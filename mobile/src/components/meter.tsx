import { StyleSheet, View } from 'react-native';
import type { Palette } from '@hangman/shared';

import { RADIUS, useAppTheme } from '@/theme';

interface MeterProps {
  /** 0..1 */
  ratio: number;
  label: string;
  color?: keyof Palette;
  height?: number;
}

/** Horizontal progress bar, announced as a progress bar by screen readers. */
export function Meter({ ratio, label, color = 'accent', height = 8 }: MeterProps) {
  const { colors } = useAppTheme();
  const pct = Math.round(Math.max(0, Math.min(1, ratio)) * 100);
  return (
    <View
      accessibilityRole="progressbar"
      accessibilityLabel={label}
      accessibilityValue={{ min: 0, max: 100, now: pct }}
      style={[styles.track, { height, backgroundColor: colors.surfaceRaised }]}>
      <View style={[styles.fill, { width: `${pct}%`, backgroundColor: colors[color] }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  track: { width: '100%', borderRadius: RADIUS.pill, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: RADIUS.pill },
});

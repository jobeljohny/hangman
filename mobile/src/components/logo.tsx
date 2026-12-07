import { StyleSheet, View } from 'react-native';
import Svg, { Circle, G, Path } from 'react-native-svg';

import { AppText } from '@/components/app-text';
import { SPACE, useAppTheme } from '@/theme';

/**
 * Brand mark: a grey gallows with the orange figure hanging from it (same paths as the web logo and the
 * icons rendered by scripts/generate-icons.mjs), optionally with the two-tone wordmark.
 */
export function Logo({ size = 40, showText = true }: { size?: number; showText?: boolean }) {
  const { colors } = useAppTheme();
  const text = { fontSize: size * 0.9, lineHeight: size };
  return (
    <View style={styles.row} accessible accessibilityRole="header" accessibilityLabel="Hangman">
      <Svg width={size * 0.875} height={size} viewBox="4 0 56 64" fill="none" strokeWidth={3.4} strokeLinecap="round" strokeLinejoin="round">
        <Path stroke={colors.textFaint} d="M9.9 60.2H41.1M18.4 60.2V3.8H46.6V12" />
        <G stroke={colors.accent}>
          <Circle cx={46.6} cy={18.8} r={6.9} />
          <Path d="M46.3 25.7L45.1 44.7M37.2 36.7L45.8 30.9L53.9 37.6M37.3 54.6L45.1 44.7L51.9 55.5" />
        </G>
      </Svg>
      {showText && (
        <AppText variant="title" style={text}>
          HANG
          <AppText variant="title" color="accent" style={text}>
            MAN
          </AppText>
        </AppText>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: SPACE[2] },
});

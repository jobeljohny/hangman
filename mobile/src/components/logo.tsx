import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

import { AppText } from '@/components/app-text';
import { SPACE, useAppTheme } from '@/theme';

/** Brand mark: a gallows (same paths as the web logo), optionally with the wordmark. */
export function Logo({ size = 40, showText = true }: { size?: number; showText?: boolean }) {
  const { colors } = useAppTheme();
  return (
    <View style={styles.row} accessible accessibilityRole="header" accessibilityLabel="Hangman">
      <Svg width={size} height={size} viewBox="0 0 40 40" fill="none" stroke={colors.accent} strokeWidth={3} strokeLinecap="round">
        <Path d="M6 36h22M12 36V5h18v6" />
        <Circle cx={30} cy={16} r={4} />
      </Svg>
      {showText && (
        <AppText variant="title" style={{ fontSize: size * 0.9, lineHeight: size }}>
          HANGMAN
        </AppText>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: SPACE[2] },
});

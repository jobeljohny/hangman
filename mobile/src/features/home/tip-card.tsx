import { Lightbulb } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';
import { TIPS } from '@hangman/shared';

import { AppText } from '@/components/app-text';
import { SPACE, useAppTheme } from '@/theme';

const ROTATE_MS = 7000;

/** Rotating gameplay tips under a lightbulb rule, starting at a random one (as on the web). */
export function TipCard() {
  const { colors } = useAppTheme();
  const [index, setIndex] = useState(() => Math.floor(Math.random() * TIPS.length));

  useEffect(() => {
    const id = setInterval(() => setIndex((i) => (i + 1) % TIPS.length), ROTATE_MS);
    return () => clearInterval(id);
  }, []);

  return (
    <View style={styles.root}>
      <View style={styles.rule} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <View style={[styles.line, { backgroundColor: colors.textFaint }]} />
        <Lightbulb size={18} color={colors.accent} />
        <View style={[styles.line, { backgroundColor: colors.textFaint }]} />
      </View>
      <View style={styles.tipBox}>
        <Animated.View key={index} entering={FadeIn.duration(400)} exiting={FadeOut.duration(200)}>
          <AppText variant="label" color="textMuted" style={styles.tip}>
            {TIPS[index]}
          </AppText>
        </Animated.View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { alignSelf: 'stretch', gap: SPACE[3] },
  rule: { flexDirection: 'row', alignItems: 'center', gap: SPACE[3] },
  line: { flex: 1, height: StyleSheet.hairlineWidth, opacity: 0.6 },
  // Fixed height so rotating tips of different lengths never shift the layout.
  tipBox: { minHeight: 60, justifyContent: 'flex-start' },
  tip: { fontStyle: 'italic', textAlign: 'center' },
});

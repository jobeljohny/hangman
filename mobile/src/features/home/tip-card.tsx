import { Lightbulb } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';
import { TIPS } from '@hangman/shared';

import { AppText } from '@/components/app-text';
import { RADIUS, SPACE, useAppTheme } from '@/theme';

const ROTATE_MS = 7000;

/** Rotating gameplay tips, starting at a random one (as on the web). */
export function TipCard() {
  const { colors } = useAppTheme();
  const [index, setIndex] = useState(() => Math.floor(Math.random() * TIPS.length));

  useEffect(() => {
    const id = setInterval(() => setIndex((i) => (i + 1) % TIPS.length), ROTATE_MS);
    return () => clearInterval(id);
  }, []);

  return (
    <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
      <Lightbulb size={18} color={colors.accent} />
      <Animated.View key={index} entering={FadeIn.duration(400)} exiting={FadeOut.duration(200)} style={styles.text}>
        <AppText variant="label" color="textMuted" style={styles.tip}>
          {TIPS[index]}
        </AppText>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACE[3],
    padding: SPACE[4],
    borderRadius: RADIUS.md,
    borderWidth: 1,
    minHeight: 84,
  },
  text: { flex: 1 },
  tip: { fontStyle: 'italic' },
});

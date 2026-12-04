import { router } from 'expo-router';
import { Play } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { TIPS } from '@hangman/shared';

import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { Logo } from '@/components/logo';
import { Screen } from '@/components/screen';
import { RADIUS, SPACE, useAppTheme } from '@/theme';

/** Play tab (home). P5 adds the signed-in summary, tip carousel and "How to play". */
export default function PlayScreen() {
  const { colors } = useAppTheme();
  const [tip] = useState(() => TIPS[Math.floor(Math.random() * TIPS.length)]);

  return (
    <Screen contentStyle={styles.content}>
      <View style={styles.hero}>
        <Logo size={56} />
        <AppText color="textMuted" style={styles.center}>
          Guess the movie, one letter at a time.
        </AppText>
      </View>

      <Button label="Play" icon={<Play size={22} color={colors.onAccent} fill={colors.onAccent} />} onPress={() => router.push('/game')} />

      <View style={[styles.tip, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <AppText variant="label" color="accent">
          TIP
        </AppText>
        <AppText color="textMuted">{tip}</AppText>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { justifyContent: 'center', gap: SPACE[6] },
  hero: { alignItems: 'center', gap: SPACE[3] },
  center: { textAlign: 'center' },
  tip: { borderRadius: RADIUS.md, borderWidth: 1, padding: SPACE[4], gap: SPACE[1] },
});

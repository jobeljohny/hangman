import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { Screen } from '@/components/screen';
import { SPACE } from '@/theme';

/** Full-screen modal over the tabs. P3 builds the game here. */
export default function GameScreen() {
  return (
    <Screen edges={['top', 'bottom']} contentStyle={styles.content}>
      <View style={styles.center}>
        <AppText variant="display">GAME</AppText>
        <AppText color="textMuted">The game screen arrives in P3.</AppText>
      </View>
      <Button label="Back" variant="secondary" onPress={() => router.back()} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { justifyContent: 'space-between' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: SPACE[2] },
});

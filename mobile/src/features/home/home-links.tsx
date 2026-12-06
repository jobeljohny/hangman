import { router } from 'expo-router';
import { ChevronRight, CircleHelp } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { FONT, RADIUS, SPACE, useAppTheme } from '@/theme';

/** Secondary action under Play: how to play, styled like the web's link pills. */
export function HomeLinks() {
  const { colors } = useAppTheme();
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel="How to play"
      onPress={() => router.push('/instructions')}
      style={({ pressed }) => [styles.pill, { backgroundColor: colors.surface, borderColor: colors.border }, pressed && { opacity: 0.85, transform: [{ scale: 0.98 }] }]}>
      <View style={[styles.badge, { backgroundColor: colors.accentSoft }]}>
        <CircleHelp size={16} color={colors.accent} />
      </View>
      <AppText numberOfLines={1} style={styles.label}>
        HOW TO PLAY
      </AppText>
      <ChevronRight size={16} color={colors.textFaint} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  pill: {
    alignSelf: 'stretch',
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACE[2],
    padding: 6,
    paddingRight: SPACE[3],
    borderRadius: RADIUS.md,
    borderWidth: 1,
    overflow: 'hidden',
  },
  badge: { width: 32, height: 32, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  label: { flex: 1, fontFamily: FONT.display, fontSize: 18, lineHeight: 22, letterSpacing: 1.4, paddingTop: 2 },
});

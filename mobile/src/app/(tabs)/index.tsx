import { router } from 'expo-router';
import { Play } from 'lucide-react-native';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AppText } from '@/components/app-text';
import { DemoBoard } from '@/features/home/demo-board';
import { Gallows } from '@/features/home/gallows';
import { PlayerCard } from '@/features/home/player-card';
import { HomeLinks } from '@/features/home/home-links';
import { TipCard } from '@/features/home/tip-card';
import { FONT, RADIUS, SPACE, useAppTheme } from '@/theme';

/** Play tab: the web title screen (phone layout). */
export default function PlayScreen() {
  const { colors } = useAppTheme();

  return (
    <SafeAreaView edges={['top']} style={[styles.root, { backgroundColor: colors.bg }]}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.hero}>
          <AppText variant="caption" color="accent" numberOfLines={1} adjustsFontSizeToFit style={styles.eyebrow}>
            THE MOVIE GUESSING GAME
          </AppText>
          <AppText accessibilityRole="header" accessibilityLabel="Hangman" style={styles.title}>
            HANG<AppText color="accent" style={styles.title}>MAN</AppText>
          </AppText>
        </View>

        <Gallows />
        <DemoBoard />

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Play"
          onPress={() => router.push('/game')}
          style={({ pressed }) => [styles.play, { backgroundColor: colors.accent }, pressed && { opacity: 0.85, transform: [{ scale: 0.98 }] }]}>
          <Play size={20} color={colors.onAccent} fill={colors.onAccent} />
          <AppText color="onAccent" style={styles.playLabel}>
            PLAY
          </AppText>
        </Pressable>

        <PlayerCard />
        <HomeLinks />
        <TipCard />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  content: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', padding: SPACE[4], gap: SPACE[3] },
  hero: { alignItems: 'center', gap: SPACE[2] },
  eyebrow: { fontWeight: '600', letterSpacing: 3.5 },
  title: { fontFamily: FONT.display, fontSize: 84, lineHeight: 80, letterSpacing: 5, textAlign: 'center' },
  play: {
    alignSelf: 'stretch',
    minHeight: 52,
    marginVertical: SPACE[2],
    borderRadius: RADIUS.pill,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACE[2],
    overflow: 'hidden',
  },
  playLabel: { fontFamily: FONT.display, fontSize: 26, lineHeight: 30, letterSpacing: 3.5, paddingTop: 2 },
});

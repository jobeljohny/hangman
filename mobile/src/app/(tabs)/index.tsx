import { router } from 'expo-router';
import { ChevronRight, CircleHelp, Play } from 'lucide-react-native';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { Logo } from '@/components/logo';
import { DemoBoard } from '@/features/home/demo-board';
import { PlayerSummary } from '@/features/home/player-summary';
import { TipCard } from '@/features/home/tip-card';
import { RADIUS, SPACE, useAppTheme } from '@/theme';

/** Play tab: the title screen (web home, phone layout). */
export default function PlayScreen() {
  const { colors } = useAppTheme();

  return (
    <SafeAreaView edges={['top']} style={[styles.root, { backgroundColor: colors.bg }]}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.hero}>
          <Logo size={52} />
          <AppText variant="caption" color="accent" numberOfLines={1} adjustsFontSizeToFit style={styles.eyebrow}>
            THE MOVIE GUESSING GAME
          </AppText>
          <AppText color="textMuted" style={styles.center}>
            One film per round. Sixty seconds. Six lives.
          </AppText>
        </View>

        <DemoBoard />

        <Button label="Play" icon={<Play size={22} color={colors.onAccent} fill={colors.onAccent} />} onPress={() => router.push('/game')} />

        <PlayerSummary />

        <Pressable
          accessibilityRole="button"
          onPress={() => router.push('/instructions')}
          android_ripple={{ color: colors.accentSoft }}
          style={[styles.link, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <CircleHelp size={22} color={colors.accent} />
          <View style={styles.grow}>
            <AppText variant="heading">How to play</AppText>
            <AppText variant="caption" color="textMuted">
              Rules, scoring and FAQ
            </AppText>
          </View>
          <ChevronRight size={18} color={colors.textFaint} />
        </Pressable>

        <TipCard />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  content: { flexGrow: 1, justifyContent: 'center', padding: SPACE[4], gap: SPACE[5] },
  hero: { alignItems: 'center', gap: SPACE[2] },
  eyebrow: { fontWeight: '700', letterSpacing: 2 },
  center: { textAlign: 'center' },
  link: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACE[3],
    padding: SPACE[4],
    borderRadius: RADIUS.md,
    borderWidth: 1,
    overflow: 'hidden',
  },
  grow: { flex: 1 },
});

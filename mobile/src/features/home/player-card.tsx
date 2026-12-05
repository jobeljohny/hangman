import { router } from 'expo-router';
import { Flame, Trophy } from 'lucide-react-native';
import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { tierProgress } from '@hangman/shared';

import { AppText } from '@/components/app-text';
import { CONTENT_ICONS } from '@/components/content-icons';
import { GoogleIcon } from '@/components/google-icon';
import { Meter } from '@/components/meter';
import { useMyStats } from '@/services/queries';
import { useAuth } from '@/stores/auth';
import { FONT, RADIUS, SPACE, useAppTheme } from '@/theme';

/** Under Play: the signed-in player's rank strip (opens Stats), or a sign-in prompt for guests. */
export function PlayerCard() {
  const status = useAuth((s) => s.status);
  if (status === 'guest') return <SignInCard />;
  if (status === 'signedIn') return <RankCard />;
  return null;
}

function RankCard() {
  const { colors } = useAppTheme();
  const { data } = useMyStats();
  if (!data) return null;

  const s = data.statistics;
  const progress = tierProgress(s.roundsWon);
  const TierIcon = CONTENT_ICONS[progress.tier.icon];
  const hint = progress.next
    ? `${progress.toNext} ${progress.toNext === 1 ? 'win' : 'wins'} to ${progress.next.name}`
    : 'Top title reached';

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${s.username}, ${progress.tier.name}. Highscore ${s.highscore}, best streak ${s.bestStreak}. ${hint}. Open stats`}
      onPress={() => router.navigate('/stats')}
      style={({ pressed }) => [styles.rank, pressed && { opacity: 0.7 }]}>
      <View style={styles.row}>
        <TierIcon size={18} color={colors.accent} />
        <AppText variant="label" numberOfLines={1} style={styles.name}>
          {s.username}
        </AppText>
        <View style={styles.stat}>
          <Trophy size={14} color={colors.textFaint} />
          <AppText style={styles.num}>{s.highscore}</AppText>
        </View>
        <View style={styles.stat}>
          <Flame size={14} color={colors.textFaint} />
          <AppText style={styles.num}>{s.bestStreak}</AppText>
        </View>
      </View>
      <Meter ratio={progress.ratio} label="Progress to next title" height={4} />
      <View style={styles.row}>
        <AppText color="accent" style={styles.tier}>
          {progress.tier.name.toUpperCase()}
        </AppText>
        <AppText variant="caption" color="textFaint" numberOfLines={1} style={styles.hint}>
          {hint}
        </AppText>
      </View>
    </Pressable>
  );
}

function SignInCard() {
  const { colors } = useAppTheme();
  const signIn = useAuth((s) => s.signIn);
  const [busy, setBusy] = useState(false);

  async function onPress() {
    setBusy(true);
    try {
      await signIn();
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={styles.signIn}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Continue with Google"
        disabled={busy}
        onPress={() => void onPress()}
        style={({ pressed }) => [
          styles.google,
          { borderColor: colors.borderStrong },
          pressed && { opacity: 0.85, transform: [{ scale: 0.98 }] },
        ]}>
        {busy ? <ActivityIndicator size="small" color={colors.accent} /> : <GoogleIcon size={18} />}
        <AppText variant="label" style={styles.googleLabel}>
          Continue with Google
        </AppText>
      </Pressable>
      <AppText variant="caption" color="textFaint" style={styles.pitch}>
        Save your runs and climb the leaderboard
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  rank: { alignSelf: 'stretch', gap: SPACE[2], paddingHorizontal: SPACE[1] },
  row: { flexDirection: 'row', alignItems: 'center', gap: SPACE[3] },
  name: { flex: 1, fontWeight: '600' },
  stat: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  num: { fontFamily: FONT.display, fontSize: 18, lineHeight: 20 },
  tier: { fontFamily: FONT.display, fontSize: 15, lineHeight: 18, letterSpacing: 1.4 },
  hint: { flex: 1, textAlign: 'right', fontSize: 12, lineHeight: 16 },
  signIn: { alignSelf: 'stretch', alignItems: 'center', gap: SPACE[2] },
  google: {
    alignSelf: 'stretch',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACE[3],
    minHeight: 48,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
  },
  googleLabel: { fontWeight: '600' },
  pitch: { textAlign: 'center' },
});

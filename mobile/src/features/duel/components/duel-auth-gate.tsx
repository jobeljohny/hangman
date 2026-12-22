import { RefreshCw, ServerCrash } from 'lucide-react-native';
import { type ReactNode, useEffect } from 'react';
import { AccessibilityInfo, ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import { MAX_DUEL_PLAYERS } from '@hangman/shared';

import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { GoogleIcon } from '@/components/google-icon';
import { StateMessage } from '@/components/state-message';
import { DuelFighters } from '@/features/duel/components/duel-fighters';
import { useAuth } from '@/stores/auth';
import { FONT, RADIUS, SPACE, useAppTheme } from '@/theme';

/**
 * Duels are for signed-in players. Shown in place of the duel screens until then, so an invite link
 * opened by a guest still lands in the room after signing in. (Choosing a username is enforced by the
 * root layout's guard.) Guests get a title screen like the web's: live pill, DUEL, the fighters.
 */
export function DuelAuthGate({ children, eyebrow = 'Live multiplayer' }: { children: ReactNode; eyebrow?: string }) {
  const { colors } = useAppTheme();
  const status = useAuth((s) => s.status);
  const signIn = useAuth((s) => s.signIn);
  const retryProfile = useAuth((s) => s.retryProfile);

  if (status === 'signedIn') return children;
  if (status === 'guest') {
    return (
      <View style={styles.hero}>
        <LivePill label={eyebrow} />
        <AppText accessibilityRole="header" accessibilityLabel="Duel" style={styles.title}>
          DU<AppText color="accent" style={styles.title}>EL</AppText>
        </AppText>

        <DuelFighters />
        <AppText style={[styles.versus, { color: colors.textFaint }]}>
          <AppText color="accent" style={styles.versus}>YOU</AppText> VS UP TO {MAX_DUEL_PLAYERS - 1} FRIENDS
        </AppText>

        <AppText color="textMuted" style={styles.lead}>
          Same movies. Same sixty seconds. Fastest guesser wins.
        </AppText>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Sign in with Google to duel"
          onPress={() => void signIn()}
          style={({ pressed }) => [styles.cta, { backgroundColor: colors.accent }, pressed && styles.pressed]}>
          <View style={[styles.googleBadge, { backgroundColor: colors.bg }]}>
            <GoogleIcon size={16} />
          </View>
          <AppText color="onAccent" style={styles.ctaLabel}>
            SIGN IN TO DUEL
          </AppText>
        </Pressable>
        <AppText variant="caption" color="textFaint">
          Your wins are saved to your stats.
        </AppText>
      </View>
    );
  }
  if (status === 'profileError') {
    return (
      <StateMessage icon={ServerCrash} message="We couldn't load your profile.">
        <Button label="Try again" variant="secondary" icon={<RefreshCw size={18} color={colors.text} />} onPress={() => void retryProfile()} />
      </StateMessage>
    );
  }
  return <ActivityIndicator style={styles.loading} color={colors.accent} size="large" />;
}

/** "● LIVE MULTIPLAYER": outlined pill with a breathing green dot. */
function LivePill({ label }: { label: string }) {
  const { colors } = useAppTheme();
  const ring = useSharedValue(3);

  useEffect(() => {
    let active = true;
    void AccessibilityInfo.isReduceMotionEnabled().then((reduce) => {
      if (!active || reduce) return;
      ring.value = withRepeat(withTiming(6, { duration: 1000, easing: Easing.inOut(Easing.ease) }), -1, true);
    });
    return () => {
      active = false;
    };
  }, [ring]);

  const halo = useAnimatedStyle(() => ({
    transform: [{ scale: (7 + ring.value * 2) / 7 }],
    opacity: 1 - (ring.value - 3) / 3,
  }));

  return (
    <View style={[styles.pill, { borderColor: colors.borderStrong }]}>
      <View style={styles.dotWrap}>
        <Animated.View style={[styles.dot, { backgroundColor: colors.successSoft }, halo]} />
        <View style={[styles.dot, { backgroundColor: colors.success }]} />
      </View>
      <AppText variant="caption" color="textMuted" style={styles.pillLabel}>
        {label.toUpperCase()}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  loading: { marginTop: SPACE[7] },
  hero: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', gap: SPACE[3], paddingVertical: SPACE[5] },
  title: { fontFamily: FONT.display, fontSize: 84, lineHeight: 80, letterSpacing: 5, textAlign: 'center' },
  versus: { fontFamily: FONT.display, fontSize: 18, lineHeight: 22, letterSpacing: 2.5 },
  lead: { textAlign: 'center', maxWidth: 300 },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACE[2],
    paddingHorizontal: SPACE[3],
    paddingVertical: SPACE[1],
    borderWidth: 1,
    borderRadius: RADIUS.pill,
  },
  pillLabel: { fontWeight: '600', letterSpacing: 2 },
  dotWrap: { width: 7, height: 7 },
  dot: { position: 'absolute', width: 7, height: 7, borderRadius: 4 },
  cta: {
    alignSelf: 'stretch',
    minHeight: 52,
    marginTop: SPACE[2],
    borderRadius: RADIUS.pill,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACE[3],
  },
  googleBadge: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  ctaLabel: { fontFamily: FONT.display, fontSize: 26, lineHeight: 30, letterSpacing: 3.5, paddingTop: 2 },
  pressed: { opacity: 0.85, transform: [{ scale: 0.98 }] },
});

import { Frown, Share2, Trophy } from 'lucide-react-native';
import { Pressable, Share, StyleSheet, View } from 'react-native';
import Animated, { FadeIn, SlideInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { SITE_INFO, type ResultAction } from '@hangman/shared';

import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { GoogleIcon } from '@/components/google-icon';
import { useAuth } from '@/stores/auth';
import { RADIUS, SPACE, useAppTheme } from '@/theme';

import { Confetti } from './confetti';

export interface RoundResult {
  won: boolean;
  round: number;
  score: number;
  roundsWon: number;
  /** Points earned by the round just won. */
  roundPoints: number;
  /** The movie title. */
  answer: string;
  /** Unsaved stateless run (the player wasn't signed in when it started). */
  isGuestRun: boolean;
}

/** Text for the native share sheet at the end of a run. */
function shareMessage({ roundsWon, score }: RoundResult) {
  const brag =
    roundsWon > 0
      ? `I guessed ${roundsWon} ${roundsWon === 1 ? 'movie' : 'movies'} in a row and scored ${score} points in ${SITE_INFO.name} 🎬`
      : `I just played ${SITE_INFO.name} 🎬`;
  return `${brag} Can you beat me? ${SITE_INFO.url}`;
}

/**
 * End-of-round panel over the game (same content as the web's result dialog). It can't be dismissed
 * by tapping outside: the player picks what's next.
 */
export function ResultSheet({ result, onAction }: { result: RoundResult; onAction: (action: ResultAction) => void }) {
  const { colors } = useAppTheme();
  const insets = useSafeAreaInsets();
  const isLoggedIn = useAuth((s) => s.status === 'signedIn');
  const signIn = useAuth((s) => s.signIn);
  const { won } = result;

  return (
    <View style={StyleSheet.absoluteFill} accessibilityViewIsModal>
      <Animated.View entering={FadeIn.duration(300)} style={[StyleSheet.absoluteFill, { backgroundColor: colors.overlay }]} />
      {won && <Confetti />}
      <Animated.View
        entering={SlideInDown.springify().damping(26).stiffness(160).mass(1)}
        style={[
          styles.sheet,
          { backgroundColor: colors.surface, borderColor: colors.border, paddingBottom: insets.bottom + SPACE[4] },
        ]}>
        <View style={[styles.badge, { backgroundColor: won ? colors.successSoft : colors.dangerSoft }]}>
          {won ? <Trophy size={30} color={colors.success} /> : <Frown size={30} color={colors.danger} />}
        </View>
        <AppText variant="title" style={styles.center} accessibilityRole="header">
          {won ? 'Nailed it! 🎉' : 'Oof, so close! 💀'}
        </AppText>
        <AppText color="textMuted" style={styles.center}>
          {won ? `Round ${result.round} cleared. Roll credits!` : 'The curtain falls on this one.'}
        </AppText>

        <View style={[styles.reveal, { backgroundColor: colors.surfaceSunken }]}>
          <AppText variant="caption" color="textMuted">
            {won ? 'The movie was' : 'It was actually'}
          </AppText>
          <AppText variant="heading" style={styles.center}>
            🎬 {result.answer}
          </AppText>
        </View>

        {won ? (
          <AppText variant="title" color="success" style={styles.center}>
            +{result.roundPoints} pts
          </AppText>
        ) : (
          <>
            <View style={styles.summary}>
              <Summary label="Score" value={result.score} />
              <Summary label="Round" value={result.round} />
              <Summary label="Wins" value={result.roundsWon} />
            </View>
            <AppText variant="caption" color="textMuted" style={styles.center}>
              {!result.isGuestRun
                ? 'Your stats have been updated.'
                : isLoggedIn
                  ? "You're signed in now. Your next game will be saved."
                  : "Guest games aren't saved. Sign in to keep your progress and climb the leaderboard."}
            </AppText>
          </>
        )}

        <View style={styles.actions}>
          {won ? (
            <Button label={`Next movie, round ${result.round + 1} →`} onPress={() => onAction('next')} />
          ) : (
            <>
              {result.isGuestRun && !isLoggedIn && (
                <Button
                  label="Sign in to save progress"
                  variant="secondary"
                  icon={<GoogleIcon size={18} />}
                  onPress={() => void signIn()}
                />
              )}
              <Button label="Try again" onPress={() => onAction('retry')} />
              <Button
                label="Share result"
                variant="secondary"
                icon={<Share2 size={18} color={colors.text} />}
                onPress={() => void Share.share({ message: shareMessage(result) }).catch(() => undefined)}
              />
              <Pressable accessibilityRole="button" onPress={() => onAction('home')} style={styles.link} hitSlop={8}>
                <AppText variant="label" color="textMuted">
                  Back to home
                </AppText>
              </Pressable>
            </>
          )}
        </View>
      </Animated.View>
    </View>
  );
}

function Summary({ label, value }: { label: string; value: number }) {
  return (
    <View style={styles.summaryItem} accessible accessibilityLabel={`${label} ${value}`}>
      <AppText variant="caption" color="textMuted">
        {label.toUpperCase()}
      </AppText>
      <AppText variant="title">{value}</AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  sheet: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    borderTopLeftRadius: RADIUS.lg,
    borderTopRightRadius: RADIUS.lg,
    borderWidth: 1,
    borderBottomWidth: 0,
    paddingHorizontal: SPACE[5],
    paddingTop: SPACE[5],
    gap: SPACE[3],
  },
  badge: { alignSelf: 'center', width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center' },
  center: { textAlign: 'center' },
  reveal: { borderRadius: RADIUS.md, padding: SPACE[3], alignItems: 'center', gap: SPACE[1] },
  summary: { flexDirection: 'row', justifyContent: 'space-around' },
  summaryItem: { alignItems: 'center' },
  actions: { gap: SPACE[3], marginTop: SPACE[2] },
  link: { alignSelf: 'center', minHeight: 48, justifyContent: 'center', paddingHorizontal: SPACE[4] },
});

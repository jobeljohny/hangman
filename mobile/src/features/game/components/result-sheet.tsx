import { useQuery } from '@tanstack/react-query';
import { Frown, Share2, Trophy } from 'lucide-react-native';
import { Pressable, Share, StyleSheet, View } from 'react-native';
import Animated, { FadeIn, SlideInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { runShareText, type ResultAction } from '@hangman/shared';

import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { GoogleIcon } from '@/components/google-icon';
import { api } from '@/services/api';
import { queryKeys } from '@/services/query-client';
import { useAuth } from '@/stores/auth';
import { FONT, RADIUS, SPACE, useAppTheme } from '@/theme';

import { Confetti } from './confetti';
import { TitleClimb } from './title-climb';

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

/**
 * End-of-round panel over the game (same layout as the web's result dialog). It can't be dismissed
 * by tapping outside: the player picks what's next.
 */
export function ResultSheet({ result, onAction }: { result: RoundResult; onAction: (action: ResultAction) => void }) {
  const { colors } = useAppTheme();
  const insets = useSafeAreaInsets();
  const isLoggedIn = useAuth((s) => s.status === 'signedIn');
  const signIn = useAuth((s) => s.signIn);
  const { won } = result;
  const tone = won ? 'success' : 'danger';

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
        <View style={styles.header}>
          <View style={[styles.badge, { backgroundColor: won ? colors.successSoft : colors.dangerSoft }]}>
            {won ? <Trophy size={28} color={colors.success} /> : <Frown size={28} color={colors.danger} />}
          </View>
          <AppText variant="title" style={styles.center} accessibilityRole="header">
            {won ? 'Nailed it! 🎉' : 'Oof, so close! 💀'}
          </AppText>
        </View>

        <View style={[styles.reveal, { backgroundColor: won ? colors.successSoft : colors.dangerSoft }]}>
          <AppText variant="caption" color="textMuted" style={styles.kicker}>
            {won ? 'THE MOVIE WAS' : 'IT WAS ACTUALLY'}
          </AppText>
          <AppText color={tone} style={styles.answer}>
            {result.answer}
          </AppText>
        </View>

        {won ? (
          <AppText color="accent" style={styles.points}>
            +{result.roundPoints} PTS
          </AppText>
        ) : (
          <>
            <View style={styles.summary}>
              <Summary label="Score" value={result.score} />
              <Summary label="Round" value={result.round} />
              <Summary label="Wins" value={result.roundsWon} />
            </View>
            {/* A saved run shows the title it earned; an unsaved one says why there's nothing to show. */}
            {!result.isGuestRun ? (
              <RunTitle runWins={result.roundsWon} />
            ) : (
              <AppText variant="caption" color="textMuted" style={styles.center}>
                {isLoggedIn
                  ? "You're signed in now. Your next game will be saved."
                  : "Guest games aren't saved. Sign in to keep your progress and climb the leaderboard."}
              </AppText>
            )}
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
                onPress={() =>
                  void Share.share({ message: runShareText(result.roundsWon, result.score) }).catch(() => undefined)
                }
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

/**
 * The title bar for a finished, saved run: from the wins before this game to the total after it.
 * A lost round adds no win and the earlier ones were recorded as they happened, so the cached stats
 * (refreshed after every round) already hold the total: the bar shows straight away.
 */
function RunTitle({ runWins }: { runWins: number }) {
  const signedIn = useAuth((s) => s.status === 'signedIn');
  const { data, isError } = useQuery({ queryKey: queryKeys.myStats, queryFn: api.getMyStats, enabled: signedIn });
  if (isError) return null;
  const total = data?.statistics.roundsWon;
  return (
    <View style={styles.title}>
      {/* Keyed by the total: should a refetch correct a stale cache, the bar starts over from there. */}
      {total !== undefined && <TitleClimb key={total} fromWins={total - runWins} toWins={total} />}
    </View>
  );
}

function Summary({ label, value }: { label: string; value: number }) {
  return (
    <View style={styles.summaryItem} accessible accessibilityLabel={`${label} ${value}`}>
      <AppText style={styles.summaryValue}>{value}</AppText>
      <AppText variant="caption" color="textMuted" style={styles.kicker}>
        {label.toUpperCase()}
      </AppText>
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
    gap: SPACE[4],
  },
  header: { alignItems: 'center', gap: SPACE[2] },
  badge: { width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center' },
  center: { textAlign: 'center' },
  kicker: { letterSpacing: 1.4 },
  reveal: { borderRadius: RADIUS.md, paddingVertical: SPACE[3], paddingHorizontal: SPACE[4], alignItems: 'center', gap: 2 },
  answer: { fontFamily: FONT.display, fontSize: 30, lineHeight: 34, letterSpacing: 1, textAlign: 'center', paddingTop: 2 },
  points: { fontFamily: FONT.display, fontSize: 32, lineHeight: 36, letterSpacing: 1.5, textAlign: 'center' },
  summary: { flexDirection: 'row' },
  summaryItem: { flex: 1, alignItems: 'center' },
  summaryValue: { fontFamily: FONT.display, fontSize: 34, lineHeight: 38, paddingTop: 2 },
  /** Kept at the bar's height in case the stats are still loading, so the sheet doesn't jump. */
  title: { minHeight: 66, justifyContent: 'center' },
  actions: { gap: SPACE[3] },
  link: { alignSelf: 'center', minHeight: 48, justifyContent: 'center', paddingHorizontal: SPACE[4] },
});

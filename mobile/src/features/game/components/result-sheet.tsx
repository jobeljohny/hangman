import { useQuery } from '@tanstack/react-query';
import { Share2, Trophy } from 'lucide-react-native';
import { Pressable, Share, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeIn, SlideInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  answerLetters,
  lettersMissing,
  lettersMissingText,
  lossHeadline,
  runShareText,
  runVsBestParts,
  runVsBestText,
  type AnswerLetter,
  type ResultAction,
  type RunVsBest,
} from '@hangman/shared';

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
  /** The round's final masked title: on a loss, it shows which letters were found. */
  template: string;
  /** A lost, saved run against the player's best (null when there's nothing to say). */
  vsBest: RunVsBest | null;
  /** Unsaved stateless run (the player wasn't signed in when it started). */
  isGuestRun: boolean;
  /** Saved runs: lifetime rounds won after this round, from the run's start totals (null: fetch them). */
  totalWins?: number | null;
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
  const letters = won ? [] : answerLetters(result.answer, result.template);
  const missing = lettersMissing(letters);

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
          {won && (
            <View style={[styles.badge, { backgroundColor: colors.successSoft }]}>
              <Trophy size={28} color={colors.success} />
            </View>
          )}
          <AppText variant="title" style={styles.center} accessibilityRole="header">
            {won ? 'Nailed it! 🎉' : lossHeadline(missing)}
          </AppText>
        </View>

        <View style={[styles.reveal, { backgroundColor: won ? colors.successSoft : colors.dangerSoft }]}>
          <AppText variant="caption" color="textMuted" style={styles.kicker}>
            {won ? 'THE MOVIE WAS' : 'IT WAS ACTUALLY'}
          </AppText>
          {won ? (
            <AppText color={tone} style={styles.answer}>
              {result.answer}
            </AppText>
          ) : (
            <MissedAnswer answer={result.answer} letters={letters} missing={missing} />
          )}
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
            {result.vsBest && (
              <AppText
                variant="label"
                color={result.vsBest.kind === 'new-best' ? 'accent' : 'textMuted'}
                style={styles.center}
                accessibilityLabel={runVsBestText(result.vsBest)}>
                {runVsBestParts(result.vsBest).map((part, i) =>
                  part.num ? (
                    <Text key={i} style={[styles.bestNumber, { color: colors.text }]}>
                      {part.text}
                    </Text>
                  ) : (
                    part.text
                  ),
                )}
              </AppText>
            )}
            {/* A saved run shows the title it earned; an unsaved one says why there's nothing to show. */}
            {!result.isGuestRun ? (
              <RunTitle runWins={result.roundsWon} totalWins={result.totalWins ?? null} />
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
 * The total comes from the totals the run's start reply carried (no request). Only without them (an
 * older server) does it fall back to the stats query.
 */
function RunTitle({ runWins, totalWins }: { runWins: number; totalWins: number | null }) {
  const signedIn = useAuth((s) => s.status === 'signedIn');
  const { data, isError } = useQuery({
    queryKey: queryKeys.myStats,
    queryFn: api.getMyStats,
    enabled: signedIn && totalWins === null,
  });
  if (totalWins === null && isError) return null;
  const total = totalWins ?? data?.statistics.roundsWon;
  return (
    <View style={styles.title}>
      {/* Keyed by the total: should a refetch correct a stale cache, the bar starts over from there. */}
      {total !== undefined && <TitleClimb key={total} fromWins={total - runWins} toWins={total} />}
    </View>
  );
}

/**
 * The answer after a loss: the letters the player found in the text colour, the ones they missed in
 * red, and how many they were short.
 */
function MissedAnswer({ answer, letters, missing }: { answer: string; letters: AnswerLetter[]; missing: number }) {
  const { colors } = useAppTheme();
  // Consecutive letters of the same kind as one span.
  const runs: { text: string; found: boolean }[] = [];
  for (const { ch, found } of letters) {
    const last = runs[runs.length - 1];
    if (last && last.found === found) last.text += ch;
    else runs.push({ text: ch, found });
  }
  return (
    <>
      <AppText style={styles.answer} accessibilityLabel={answer}>
        {runs.map((run, i) => (
          <Text key={i} style={{ color: run.found ? colors.text : colors.danger }}>
            {run.text}
          </Text>
        ))}
      </AppText>
      {missing > 0 && (
        <AppText variant="caption" color="danger">
          {lettersMissingText(missing)}
        </AppText>
      )}
    </>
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
  bestNumber: { fontWeight: '700', fontVariant: ['tabular-nums'] },
  summaryValue: { fontFamily: FONT.display, fontSize: 34, lineHeight: 38, paddingTop: 2 },
  /** Kept at the bar's height in case the stats are still loading, so the sheet doesn't jump. */
  title: { minHeight: 66, justifyContent: 'center' },
  actions: { gap: SPACE[3] },
  link: { alignSelf: 'center', minHeight: 48, justifyContent: 'center', paddingHorizontal: SPACE[4] },
});

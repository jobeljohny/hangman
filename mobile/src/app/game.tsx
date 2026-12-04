import { useKeepAwake } from 'expo-keep-awake';
import { router, usePreventRemove } from 'expo-router';
import { Binary, X } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, StyleSheet, ToastAndroid, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { achievementById, correctKeys, type GameEvent, type GuessFeedback as Feedback, type ResultAction } from '@hangman/shared';

import { AppText } from '@/components/app-text';
import { AchievementToasts, type Toast } from '@/features/game/components/achievement-toast';
import { GameHud } from '@/features/game/components/game-hud';
import { GuessFeedback } from '@/features/game/components/guess-feedback';
import { HangmanFigure } from '@/features/game/components/hangman-figure';
import { Keypad } from '@/features/game/components/keypad';
import { ResultSheet, type RoundResult } from '@/features/game/components/result-sheet';
import { WordDisplay, type WordFlash } from '@/features/game/components/word-display';
import { cue, preloadGameSounds } from '@/features/game/feedback';
import { useGameSession } from '@/features/game/use-game-session';
import { queryClient, queryKeys } from '@/services/query-client';
import { onRunFinished } from '@/services/review';
import { RADIUS, SPACE, useAppTheme } from '@/theme';

const FLASH_MS = 600;

let lastToastId = 0;
/** Outside the component: mutating module state inside it would make the React Compiler skip the screen. */
const toast = (title: string, message: string): Toast => ({ id: ++lastToastId, title, message });

/** The game: full-screen modal over the tabs. Renders the session's state; the Worker owns the rules. */
export default function GameScreen() {
  useKeepAwake();
  const { colors } = useAppTheme();
  const { height } = useWindowDimensions();
  // Bigger gallows on tall screens, but never crowding the word and keypad.
  const figureSize = Math.round(Math.min(180, Math.max(110, height * 0.18)));

  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [flash, setFlash] = useState<WordFlash | null>(null);
  const [result, setResult] = useState<RoundResult | null>(null);
  const [toasts, setToasts] = useState<Toast[]>([]);
  /** Set when the run can't continue: allows leaving without the confirm prompt. */
  const [leaving, setLeaving] = useState(false);

  useEffect(preloadGameSounds, []);

  const game = useGameSession(onEvent);
  const { view, busy, pendingKeys, session } = game;

  function onEvent(event: GameEvent) {
    switch (event.type) {
      case 'feedback': {
        const { kind } = event.feedback;
        setFeedback(event.feedback);
        setFlash({ kind: kind === 'correct' || kind === 'repeat-correct' ? 'correct' : 'wrong', id: Date.now() });
        if (kind === 'correct') cue('correct');
        else if (kind === 'wrong') cue('wrong');
        break;
      }
      case 'round-over': {
        const snap = session.getSnapshot();
        const v = snap.view;
        if (!v) break;
        cue(event.won ? 'win' : 'lose');
        setResult({
          won: event.won,
          round: v.round,
          score: v.score,
          roundsWon: v.roundsWon,
          roundPoints: snap.roundPoints,
          answer: v.answer ?? '',
          isGuestRun: snap.isGuestRun,
        });
        // Stats and leaderboard changed for signed-in runs.
        if (!snap.isGuestRun) {
          void queryClient.invalidateQueries({ queryKey: queryKeys.me });
          void queryClient.invalidateQueries({ queryKey: queryKeys.leaderboard });
        }
        break;
      }
      case 'achievements': {
        const titles = event.ids.map((id) => achievementById(id)?.title).filter((t): t is string => !!t);
        const next: Toast[] =
          titles.length <= 2
            ? titles.map((t) => toast('Achievement unlocked', t))
            : [toast('Achievements unlocked', `${titles.length} new achievements. Check your stats!`)];
        setToasts((q) => [...q, ...next]);
        break;
      }
      case 'abort':
        ToastAndroid.show(
          event.reason === 'session-replaced'
            ? 'This game was replaced by a newer one (another device?).'
            : 'Could not reach the game server. Please try again.',
          ToastAndroid.LONG,
        );
        setLeaving(true);
        break;
      case 'username-required':
        break; // not used on mobile: the router guard handles onboarding
    }
  }

  // Leave once the prompt guard below is lifted.
  useEffect(() => {
    if (leaving) router.back();
  }, [leaving]);

  // Clear the word flash after its animation.
  useEffect(() => {
    if (!flash) return;
    const t = setTimeout(() => setFlash(null), FLASH_MS);
    return () => clearTimeout(t);
  }, [flash]);

  const roundActive = view?.status === 'active';
  // Catches system back (incl. predictive back), gestures and the close button.
  usePreventRemove(roundActive && !leaving, () => {
    Alert.alert('Leave the game?', 'The current round will be lost.', [
      { text: 'Keep playing', style: 'cancel' },
      // Re-dispatching the intercepted action gets intercepted again; lift the guard, then leave (effect above).
      { text: 'Leave', style: 'destructive', onPress: () => setLeaving(true) },
    ]);
  });

  function press(key: string) {
    cue('tap');
    session.guess(key);
  }

  function onResultAction(action: ResultAction) {
    // A lost round ends the run: a good moment (maybe) to ask for a rating, once the player moves on.
    if (result && !result.won) void onRunFinished(result.roundsWon);
    setResult(null);
    setFeedback(null);
    if (action === 'next') void session.nextRound();
    else if (action === 'retry') void session.start();
    else router.back();
  }

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: colors.bg }]} edges={['top', 'bottom']}>
      <View style={styles.topBar}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Close game"
          onPress={() => router.back()}
          hitSlop={8}
          android_ripple={{ color: colors.accentSoft, borderless: true, radius: 22 }}
          style={styles.close}>
          <X size={24} color={colors.textMuted} />
        </Pressable>
        {view?.hasDigit && (
          <View style={[styles.badge, { backgroundColor: colors.accentSoft }]} accessibilityLabel="This title contains digits">
            <Binary size={14} color={colors.accent} />
            <AppText variant="caption" color="accent" style={styles.badgeText}>
              Digits
            </AppText>
          </View>
        )}
      </View>

      <View style={styles.content}>
        <GameHud round={view?.round ?? 1} score={view?.score ?? 0} secondsLeft={game.secondsLeft} totalSeconds={game.totalSeconds} />

        {view ? (
          <View style={styles.stage}>
            <View style={styles.gallows}>
              <HangmanFigure wrong={view.maxLives - view.lives} max={view.maxLives} size={figureSize} />
              <View style={styles.misses} accessibilityLabel="Wrong guesses">
                {view.wrongKeys.map((k) => (
                  <View key={k} style={[styles.miss, { backgroundColor: colors.dangerSoft }]}>
                    <AppText variant="label" color="danger" style={styles.missText}>
                      {k.toUpperCase()}
                    </AppText>
                  </View>
                ))}
              </View>
            </View>
            <WordDisplay template={view.template} flash={flash} />
          </View>
        ) : (
          <View style={styles.stage}>
            <ActivityIndicator size="large" color={colors.accent} accessibilityLabel="Loading the movie" />
          </View>
        )}

        <GuessFeedback feedback={feedback} />
        <Keypad
          showDigits={view?.hasDigit ?? false}
          correctKeys={view ? correctKeys(view) : []}
          wrongKeys={view?.wrongKeys ?? []}
          pendingKeys={pendingKeys}
          disabled={!roundActive || busy}
          onPress={press}
        />
      </View>

      {result && <ResultSheet result={result} onAction={onResultAction} />}
      {/* Last, so unlocks announced with the round result show above the result sheet. */}
      <AchievementToasts queue={toasts} onDone={(id) => setToasts((q) => q.filter((t) => t.id !== id))} />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: SPACE[2],
    minHeight: 48,
  },
  close: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACE[1],
    paddingHorizontal: SPACE[2],
    paddingVertical: 2,
    borderRadius: RADIUS.pill,
    marginRight: SPACE[2],
  },
  badgeText: { fontWeight: '600' },
  content: { flex: 1, paddingHorizontal: SPACE[4], paddingBottom: SPACE[3], gap: SPACE[3] },
  stage: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: SPACE[4] },
  gallows: { alignItems: 'center', gap: SPACE[2] },
  misses: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: SPACE[1], minHeight: 28 },
  miss: { width: 28, height: 28, borderRadius: RADIUS.sm, alignItems: 'center', justifyContent: 'center' },
  missText: { fontWeight: '700' },
});

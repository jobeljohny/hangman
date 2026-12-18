import { useKeepAwake } from 'expo-keep-awake';
import { router, usePreventRemove } from 'expo-router';
import { Binary } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, ToastAndroid, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { achievementById, correctKeys, type GameEvent, type GuessFeedback as Feedback, type ResultAction } from '@hangman/shared';

import { AppText } from '@/components/app-text';
import { confirmDialog } from '@/components/dialog';
import { AchievementToasts, type Toast } from '@/features/game/components/achievement-toast';
import { ClueLine } from '@/features/game/components/clue-line';
import { GameHud } from '@/features/game/components/game-hud';
import { GuessFeedback } from '@/features/game/components/guess-feedback';
import { HangmanFigure } from '@/features/game/components/hangman-figure';
import { Keypad } from '@/features/game/components/keypad';
import { ResultSheet, type RoundResult } from '@/features/game/components/result-sheet';
import { WordDisplay, type WordFlash } from '@/features/game/components/word-display';
import { cue, preloadGameSounds } from '@/features/game/feedback';
import { useGameSession } from '@/features/game/use-game-session';
import { isOnlineNow } from '@/services/network';
import { queryClient, queryKeys } from '@/services/query-client';
import { onRunFinished } from '@/services/review';
import { RADIUS, SPACE, useAppTheme } from '@/theme';

/** See the round-over handler. */
const STATS_REFRESH_DELAY_MS = 1_500;
const FLASH_MS = 600;
const FIGURE_MIN = 72;
const FIGURE_MAX = 180;
/** Misses row height (28) + its gap above. */
const MISSES_HEIGHT = 28 + SPACE[2];

let lastToastId = 0;
/** Outside the component: mutating module state inside it would make the React Compiler skip the screen. */
const toast = (title: string, message: string): Toast => ({ id: ++lastToastId, title, message });

/** The game: full-screen modal over the tabs. Renders the session's state; the Worker owns the rules. */
export default function GameScreen() {
  useKeepAwake();
  const { colors } = useAppTheme();
  // The gallows takes whatever height the stage has left after the word (which can wrap to several
  // lines) and the misses row: big on tall phones, never overlapping the HUD or keypad on small ones.
  const [stageHeight, setStageHeight] = useState(0);
  const [wordHeight, setWordHeight] = useState(0);
  const figureSize = stageHeight
    ? Math.round(Math.min(FIGURE_MAX, Math.max(FIGURE_MIN, ((stageHeight - wordHeight - MISSES_HEIGHT - 3 * SPACE[3]) * 200) / 230)))
    : FIGURE_MIN;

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
          // Over the WebSocket the result is shown before the server records it (a few ms later):
          // refresh a moment after, so the stats tab doesn't refetch the old numbers.
          setTimeout(() => {
            void queryClient.invalidateQueries({ queryKey: queryKeys.me });
            void queryClient.invalidateQueries({ queryKey: queryKeys.leaderboard });
          }, STATS_REFRESH_DELAY_MS);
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
            : isOnlineNow()
              ? 'Could not reach the game server. Please try again.'
              : "You're offline. Connect to the internet to play.",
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
    confirmDialog({
      title: 'Leave the game?',
      message: 'The current round will be lost.',
      cancelLabel: 'Keep playing',
      confirmLabel: 'Leave',
      destructive: true,
      // Re-dispatching the intercepted action gets intercepted again; lift the guard, then leave (effect above).
      onConfirm: () => setLeaving(true),
    });
  });

  function press(key: string) {
    cue('tap');
    session.guess(key);
  }

  function onResultAction(action: ResultAction) {
    // A lost round ends the run: a good moment (maybe) to ask for a rating, once the player moves on.
    if (result && !result.won) void onRunFinished(result.roundsWon);
    if (action === 'home') {
      // Leave with the sheet in place: the screen unmounts with it, so nothing re-renders while it closes.
      router.back();
      return;
    }
    setResult(null);
    setFeedback(null);
    if (action === 'next') void session.nextRound();
    else void session.start();
  }

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: colors.bg }]} edges={['top', 'bottom']}>
      {/* While the result sheet is open the game behind it is hidden from screen readers (Android has no modal flag).
          collapsable={false}: a layout-only View is flattened away by Fabric unless a prop like this one forces it to
          exist, so toggling the prop re-parented the whole game; racing the screen's removal ("Back to home"),
          that crashed on Android 13 ("The specified child already has a parent"). */}
      <View style={styles.root} collapsable={false} importantForAccessibility={result ? 'no-hide-descendants' : 'auto'}>
        <View style={styles.content}>
          <GameHud round={view?.round ?? 1} score={view?.score ?? 0} secondsLeft={game.secondsLeft} totalSeconds={game.totalSeconds} />
          {game.reconnecting && (
            <AppText variant="caption" color="textMuted" style={styles.reconnecting} accessibilityLiveRegion="polite">
              Reconnecting… your guesses are kept.
            </AppText>
          )}

          {view ? (
            <View style={styles.stage} onLayout={(e) => setStageHeight(e.nativeEvent.layout.height)}>
              <View style={styles.gallows}>
                <View style={{ width: figureSize, height: (figureSize * 230) / 200 }}>
                  {view.hasDigit && (
                    <View style={[styles.badge, styles.badgeBeside, { backgroundColor: colors.accentSoft }]} accessibilityLabel="This title contains digits">
                      <Binary size={14} color={colors.accent} />
                      <AppText variant="caption" color="accent" style={styles.badgeText}>
                        Digits
                      </AppText>
                    </View>
                  )}
                  <HangmanFigure wrong={view.maxLives - view.lives} max={view.maxLives} size={figureSize} />
                </View>
                <View
                  style={styles.misses}
                  accessible
                  accessibilityLabel={
                    view.wrongKeys.length
                      ? `Wrong guesses: ${view.wrongKeys.map((k) => k.toUpperCase()).join(', ')}`
                      : 'No wrong guesses yet'
                  }>
                  {view.wrongKeys.map((k) => (
                    <View key={k} style={[styles.miss, { backgroundColor: colors.dangerSoft }]}>
                      <AppText variant="label" color="danger" style={styles.missText}>
                        {k.toUpperCase()}
                      </AppText>
                    </View>
                  ))}
                </View>
              </View>
              <View onLayout={(e) => setWordHeight(e.nativeEvent.layout.height)}>
                <WordDisplay template={view.template} flash={flash} />
                <ClueLine view={view} />
              </View>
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

      </View>
      {result && <ResultSheet result={result} onAction={onResultAction} />}
      {/* Last, so unlocks announced with the round result show above the result sheet. */}
      <AchievementToasts queue={toasts} onDone={(id) => setToasts((q) => q.filter((t) => t.id !== id))} />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  reconnecting: { textAlign: 'center' },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACE[1],
    paddingHorizontal: SPACE[2],
    paddingVertical: 2,
    borderRadius: RADIUS.pill,
    marginRight: SPACE[2],
  },
  badgeBeside: { position: 'absolute', top: SPACE[2], right: '100%', marginRight: SPACE[2] },
  badgeText: { fontWeight: '600' },
  content: { flex: 1, paddingHorizontal: SPACE[4], paddingTop: SPACE[3], paddingBottom: SPACE[3], gap: SPACE[3] },
  stage: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: SPACE[3], overflow: 'hidden' },
  gallows: { alignItems: 'center', gap: SPACE[2] },
  misses: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: SPACE[1], minHeight: 28 },
  miss: { width: 28, height: 28, borderRadius: RADIUS.sm, alignItems: 'center', justifyContent: 'center' },
  missText: { fontWeight: '700' },
});

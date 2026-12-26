import { useKeepAwake } from 'expo-keep-awake';
import { router, usePreventRemove } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, ToastAndroid, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  achievementById,
  correctKeys,
  runVsBest,
  STATS_SETTLE_MS,
  type BestAtRunStart,
  type GameEvent,
  type GuessFeedback as Feedback,
  type ResultAction,
  type UserStat,
} from '@hangman/shared';

import { AppText } from '@/components/app-text';
import { confirmDialog } from '@/components/dialog';
import { AchievementToasts, type Toast } from '@/features/game/components/achievement-toast';
import { ClueLine } from '@/features/game/components/clue-line';
import { GameHud } from '@/features/game/components/game-hud';
import { GuessFeedback } from '@/features/game/components/guess-feedback';
import { GallowsBoard, useGallowsLayout } from '@/features/game/components/gallows-board';
import { Keypad } from '@/features/game/components/keypad';
import { ResultSheet, type RoundResult } from '@/features/game/components/result-sheet';
import { WordDisplay, type WordFlash } from '@/features/game/components/word-display';
import { cue, preloadGameSounds } from '@/features/game/feedback';
import { useGameSession } from '@/features/game/use-game-session';
import { isOnlineNow } from '@/services/network';
import { queryClient, queryKeys } from '@/services/query-client';
import { onRunFinished } from '@/services/review';
import { SPACE, useAppTheme } from '@/theme';

const FLASH_MS = 600;
const FIGURE_MIN = 72;
const FIGURE_MAX = 180;

let lastToastId = 0;
/** Outside the component: mutating module state inside it would make the React Compiler skip the screen. */
const toast = (title: string, message: string): Toast => ({ id: ++lastToastId, title, message });

/** The game: full-screen modal over the tabs. Renders the session's state; the Worker owns the rules. */
export default function GameScreen() {
  useKeepAwake();
  const { colors } = useAppTheme();
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [flash, setFlash] = useState<WordFlash | null>(null);
  const [result, setResult] = useState<RoundResult | null>(null);
  const [toasts, setToasts] = useState<Toast[]>([]);
  /** Set when the run can't continue: allows leaving without the confirm prompt. */
  const [leaving, setLeaving] = useState(false);

  useEffect(preloadGameSounds, []);

  const game = useGameSession(onEvent);
  const { view, busy, pendingKeys, session } = game;
  // The gallows takes whatever height the stage has left after the word: big on tall phones, never
  // overlapping the HUD or keypad on small ones. Its missed letters sit beside it, not under it.
  const gallows = useGallowsLayout({ lives: view?.maxLives ?? 0, min: FIGURE_MIN, max: FIGURE_MAX });

  // The best score as the run started (or was resumed), for the loss panel's "short of your best"
  // line. From the totals the run's start reply carries, else the stats the home screen cached: no
  // request of its own.
  const bestAtStart = useRef<BestAtRunStart | null>(null);
  /** Lifetime rounds won as the run started, and the run's wins then (for the title bar's total). */
  const winsAtStart = useRef<{ total: number; runWins: number } | null>(null);
  /** Best score of the runs finished on this screen, in case the cache hasn't caught up with them yet. */
  const bestSeen = useRef(0);
  useEffect(() => {
    if (view?.status !== 'active' || session.getSnapshot().isGuestRun) return;
    if (view.lifetime) {
      // A new run's start reply.
      bestAtStart.current = { highscore: Math.max(view.lifetime.highscore, bestSeen.current), runScore: view.score };
      winsAtStart.current = { total: view.lifetime.roundsWon, runWins: view.roundsWon };
      return;
    }
    if (bestAtStart.current) return;
    const cached = queryClient.getQueryData<UserStat>(queryKeys.myStats);
    if (!cached) return;
    bestAtStart.current = { highscore: Math.max(cached.statistics.highscore, bestSeen.current), runScore: view.score };
  }, [view, session]);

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
        const vsBest = event.won || snap.isGuestRun ? null : runVsBest(v.score, bestAtStart.current);
        const wins = winsAtStart.current;
        const totalWins = snap.isGuestRun || !wins ? null : wins.total + v.roundsWon - wins.runWins;
        if (!event.won) {
          bestSeen.current = Math.max(bestSeen.current, v.score);
          bestAtStart.current = null; // the next run takes its own
          winsAtStart.current = null;
        }
        setResult({
          won: event.won,
          round: v.round,
          score: v.score,
          roundsWon: v.roundsWon,
          roundPoints: snap.roundPoints,
          answer: v.answer ?? '',
          template: v.template,
          vsBest,
          isGuestRun: snap.isGuestRun,
          totalWins,
        });
        // Stats and leaderboard changed for signed-in runs: refresh once the server has recorded the
        // result.
        if (!snap.isGuestRun) {
          setTimeout(() => {
            void queryClient.invalidateQueries({ queryKey: queryKeys.me });
            void queryClient.invalidateQueries({ queryKey: queryKeys.leaderboard });
          }, STATS_SETTLE_MS);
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
            <View style={[styles.stage, !gallows.ready && styles.hidden]} onLayout={gallows.onStageLayout}>
              <GallowsBoard
                size={gallows.figureSize}
                lives={view.lives}
                maxLives={view.maxLives}
                wrongKeys={view.wrongKeys}
                hasDigit={view.hasDigit}
              />
              <View onLayout={gallows.onWordLayout}>
                <WordDisplay template={view.template} flash={flash} />
                <ClueLine view={view} />
              </View>
            </View>
          ) : (
            <View style={styles.stage} onLayout={gallows.onStageLayout}>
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
  content: { flex: 1, paddingHorizontal: SPACE[4], paddingTop: SPACE[3], paddingBottom: SPACE[3], gap: SPACE[3] },
  stage: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: SPACE[3], overflow: 'hidden' },
  hidden: { opacity: 0 },
});

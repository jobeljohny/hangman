import { AlarmClockOff, Binary, CircleCheck, CircleX } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { ROUND_SECONDS, type DuelBoard, type DuelPlayer, type GuessFeedback as Feedback } from '@hangman/shared';

import { AppText } from '@/components/app-text';
import { ClueLine } from '@/features/game/components/clue-line';
import { GameHud } from '@/features/game/components/game-hud';
import { GuessFeedback } from '@/features/game/components/guess-feedback';
import { HangmanFigure } from '@/features/game/components/hangman-figure';
import { Keypad } from '@/features/game/components/keypad';
import { WordDisplay, type WordFlash } from '@/features/game/components/word-display';
import { RADIUS, SPACE, useAppTheme } from '@/theme';
import { LeaveButton } from './duel-ui';
import { OpponentStrip } from './opponent-strip';

const FIGURE_MIN = 64;
const FIGURE_MAX = 160;
/** Misses row height (28) + its gap above. */
const MISSES_HEIGHT = 28 + SPACE[2];

interface DuelRoundProps {
  round: number;
  rounds: number;
  board: DuelBoard;
  me: DuelPlayer | null;
  opponents: readonly DuelPlayer[];
  secondsLeft: number;
  pendingKeys: ReadonlySet<string>;
  feedback: Feedback | null;
  flash: WordFlash | null;
  onPress: (key: string) => void;
  onLeave: () => void;
}

/**
 * One duel round: the solo game's board, with a leave button in the HUD, the opponents under it and a
 * status banner (in place of the guess feedback) once this player is done or the clock ran out.
 */
export function DuelRound({
  round,
  rounds,
  board: b,
  me,
  opponents,
  secondsLeft,
  pendingKeys,
  feedback,
  flash,
  onPress,
  onLeave,
}: DuelRoundProps) {
  const { colors } = useAppTheme();
  // Same sizing as the solo game: the gallows takes the height left after the word and the misses.
  const [stageHeight, setStageHeight] = useState(0);
  const [wordHeight, setWordHeight] = useState(0);
  const figureSize = stageHeight
    ? Math.round(Math.min(FIGURE_MAX, Math.max(FIGURE_MIN, ((stageHeight - wordHeight - MISSES_HEIGHT - 3 * SPACE[3]) * 200) / 230)))
    : FIGURE_MIN;

  // At 0 the server ends the round a moment later: no more guesses meanwhile.
  const timeUp = secondsLeft <= 0;
  const playing = b.status === 'playing' && !timeUp;
  const correctKeys = b.guessedKeys.filter((k) => !b.wrongKeys.includes(k));

  return (
    <View style={styles.root}>
      <GameHud
        round={round}
        rounds={rounds}
        score={me?.score ?? 0}
        secondsLeft={secondsLeft}
        totalSeconds={ROUND_SECONDS}
        leading={<LeaveButton onPress={onLeave} />}
      />
      <OpponentStrip players={opponents} />

      <View style={styles.stage} onLayout={(e) => setStageHeight(e.nativeEvent.layout.height)}>
        <View style={styles.gallows}>
          <View style={{ width: figureSize, height: (figureSize * 230) / 200 }}>
            {b.hasDigit && (
              <View style={[styles.badge, { backgroundColor: colors.accentSoft }]} accessibilityLabel="This title contains digits">
                <Binary size={14} color={colors.accent} />
                <AppText variant="caption" color="accent" style={styles.badgeText}>
                  Digits
                </AppText>
              </View>
            )}
            <HangmanFigure wrong={b.maxLives - b.lives} max={b.maxLives} size={figureSize} />
          </View>
          <View
            style={styles.misses}
            accessible
            accessibilityLabel={
              b.wrongKeys.length ? `Wrong guesses: ${b.wrongKeys.map((k) => k.toUpperCase()).join(', ')}` : 'No wrong guesses yet'
            }>
            {b.wrongKeys.map((k) => (
              <View key={k} style={[styles.miss, { backgroundColor: colors.dangerSoft }]}>
                <AppText variant="label" color="danger" style={styles.missText}>
                  {k.toUpperCase()}
                </AppText>
              </View>
            ))}
          </View>
        </View>
        <View onLayout={(e) => setWordHeight(e.nativeEvent.layout.height)}>
          <WordDisplay template={b.template} flash={flash} />
          <ClueLine view={b} />
        </View>
      </View>

      {playing ? <GuessFeedback feedback={feedback} /> : <Banner status={b.status === 'playing' ? 'time' : b.status} points={b.points} />}
      <Keypad
        showDigits={b.hasDigit}
        correctKeys={correctKeys}
        wrongKeys={b.wrongKeys}
        pendingKeys={pendingKeys}
        disabled={!playing}
        onPress={onPress}
      />
    </View>
  );
}

function Banner({ status, points }: { status: 'solved' | 'failed' | 'time'; points: number }) {
  const { colors } = useAppTheme();
  const solved = status === 'solved';
  const tone = solved ? 'success' : 'danger';
  const Icon = solved ? CircleCheck : status === 'failed' ? CircleX : AlarmClockOff;
  return (
    <Animated.View
      entering={FadeIn.duration(250)}
      accessibilityLiveRegion="polite"
      style={[styles.done, { backgroundColor: solved ? colors.successSoft : colors.dangerSoft }]}>
      <Icon size={18} color={colors[tone]} />
      <AppText variant="label" color={tone} style={styles.doneText}>
        {solved ? `Solved! +${points}` : status === 'failed' ? 'Out of lives' : "Time's up!"}
      </AppText>
      <AppText variant="caption" color="textMuted">
        {status === 'time' ? '· revealing the movie…' : '· waiting for the others…'}
      </AppText>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, gap: SPACE[3] },
  stage: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: SPACE[3], overflow: 'hidden' },
  gallows: { alignItems: 'center', gap: SPACE[2] },
  badge: {
    position: 'absolute',
    top: SPACE[2],
    right: '100%',
    marginRight: SPACE[2],
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACE[1],
    paddingHorizontal: SPACE[2],
    paddingVertical: 2,
    borderRadius: RADIUS.pill,
  },
  badgeText: { fontWeight: '600' },
  misses: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: SPACE[1], minHeight: 28 },
  miss: { width: 28, height: 28, borderRadius: RADIUS.sm, alignItems: 'center', justifyContent: 'center' },
  missText: { fontWeight: '700' },
  done: {
    minHeight: 40,
    borderRadius: RADIUS.pill,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACE[2],
    paddingHorizontal: SPACE[4],
  },
  doneText: { fontWeight: '700' },
});

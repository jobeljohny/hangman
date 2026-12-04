import { StyleSheet, View } from 'react-native';
import type { GuessFeedback as Feedback } from '@hangman/shared';

import { AppText } from '@/components/app-text';
import { RADIUS, SPACE, useAppTheme } from '@/theme';

const MESSAGES: Record<Feedback['kind'], string> = {
  correct: 'is in the title',
  wrong: 'is not in the title',
  'repeat-correct': 'is already revealed',
  'repeat-wrong': 'was already a miss',
};

/** One-line status under the word: the latest guess's result, or a prompt. */
export function GuessFeedback({ feedback }: { feedback: Feedback | null }) {
  const { colors } = useAppTheme();
  const look =
    feedback?.kind === 'correct'
      ? { bg: colors.successSoft, fg: 'success' as const }
      : feedback?.kind === 'wrong' || feedback?.kind === 'repeat-wrong'
        ? { bg: colors.dangerSoft, fg: 'danger' as const }
        : feedback?.kind === 'repeat-correct'
          ? { bg: colors.accentSoft, fg: 'accent' as const }
          : { bg: colors.surfaceRaised, fg: 'textMuted' as const };

  return (
    <View accessibilityLiveRegion="polite" style={[styles.pill, { backgroundColor: look.bg }]}>
      {feedback ? (
        <>
          <View style={[styles.key, { backgroundColor: colors.surface }]}>
            <AppText variant="label" style={styles.bold}>
              {feedback.key.toUpperCase()}
            </AppText>
          </View>
          <AppText variant="label" color={look.fg}>
            {MESSAGES[feedback.kind]}
          </AppText>
        </>
      ) : (
        <AppText variant="label" color="textMuted">
          Tap a key to guess a letter
        </AppText>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  pill: {
    minHeight: 40,
    borderRadius: RADIUS.pill,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACE[2],
    paddingHorizontal: SPACE[4],
  },
  key: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  bold: { fontWeight: '700' },
});

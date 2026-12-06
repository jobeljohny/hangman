import { Clapperboard } from 'lucide-react-native';
import { Fragment } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { clueText, type GameView } from '@hangman/shared';

import { AppText } from '@/components/app-text';
import { FONT, SPACE, useAppTheme } from '@/theme';

/**
 * The movie clue under the word, styled like a credits line: the year in the display font, the
 * genres as small tracked labels (same look as the HUD's ROUND / SCORE). Renders nothing without
 * a clue. Pass `round` so the entrance animation replays each round.
 */
export function ClueLine({ view }: { view: Pick<GameView, 'year' | 'genres' | 'round'> }) {
  const { colors } = useAppTheme();
  const text = clueText(view);
  if (!text) return null;
  const genres = view.genres ?? [];

  return (
    <Animated.View
      key={view.round}
      entering={FadeInDown.duration(280)}
      accessible
      accessibilityLabel={`Clue: ${text}`}
      style={styles.line}>
      <Clapperboard size={13} color={colors.accent} />
      {view.year ? (
        <AppText variant="title" maxFontSizeMultiplier={1.2} style={styles.year}>
          {view.year}
        </AppText>
      ) : null}
      {view.year && genres.length ? <View style={[styles.divider, { backgroundColor: colors.borderStrong }]} /> : null}
      {genres.map((genre, i) => (
        <Fragment key={genre}>
          {i > 0 && <View style={[styles.dot, { backgroundColor: colors.accent }]} />}
          <AppText variant="caption" color="textMuted" maxFontSizeMultiplier={1.2} style={styles.genre}>
            {genre.toUpperCase()}
          </AppText>
        </Fragment>
      ))}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  line: {
    alignSelf: 'center',
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'center',
    columnGap: SPACE[2],
    rowGap: SPACE[1],
    maxWidth: '100%',
    marginTop: SPACE[5],
  },
  year: { fontFamily: FONT.display, fontSize: 17, lineHeight: 19, letterSpacing: 1, fontVariant: ['tabular-nums'] },
  divider: { width: StyleSheet.hairlineWidth, height: 11 },
  genre: { fontSize: 10, lineHeight: 13, fontWeight: '600', letterSpacing: 1.3 },
  dot: { width: 3, height: 3, borderRadius: 2, opacity: 0.7 },
});

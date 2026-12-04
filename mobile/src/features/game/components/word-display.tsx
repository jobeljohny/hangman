import { useEffect } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import Animated, { ZoomIn, useAnimatedStyle, useSharedValue, withSequence, withTiming } from 'react-native-reanimated';

import { FONT, SPACE, useAppTheme } from '@/theme';

/** A guess result to flash; `id` changes per guess so the same kind twice in a row re-triggers. */
export interface WordFlash {
  kind: 'correct' | 'wrong';
  id: number;
}

interface Slot {
  char: string;
  /** `_` in the server template: still hidden. */
  hidden: boolean;
  /** Punctuation is shown as-is, without an underline. */
  punctuation: boolean;
}

const MAX_CELL = 30;
const MIN_CELL = 16;
const H_PADDING = SPACE[4] * 2;

/**
 * The masked title. The server template uses `_` for hidden letters and `/` between words; each word
 * is an unbreakable group, so long titles wrap at word boundaries. Cell size shrinks to fit the
 * longest word on one line.
 */
export function WordDisplay({ template, flash }: { template: string; flash: WordFlash | null }) {
  const { colors } = useAppTheme();
  const { width } = useWindowDimensions();

  const words: Slot[][] = template
    .split('/')
    .filter(Boolean)
    .map((word) =>
      [...word].map((char) => ({ char, hidden: char === '_', punctuation: char !== '_' && !/[a-z0-9]/i.test(char) })),
    );
  const longest = Math.max(1, ...words.map((w) => w.length));
  const gap = 4;
  const cell = Math.max(MIN_CELL, Math.min(MAX_CELL, Math.floor((width - H_PADDING) / longest) - gap));
  const hiddenCount = [...template].filter((c) => c === '_').length;

  const shake = useSharedValue(0);
  useEffect(() => {
    if (flash?.kind !== 'wrong') return;
    shake.value = withSequence(
      withTiming(-6, { duration: 50 }),
      withTiming(6, { duration: 80 }),
      withTiming(-6, { duration: 80 }),
      withTiming(6, { duration: 80 }),
      withTiming(0, { duration: 50 }),
    );
  }, [flash, shake]);
  const shakeStyle = useAnimatedStyle(() => ({ transform: [{ translateX: shake.value }] }));

  const charColor = flash?.kind === 'correct' ? colors.success : colors.text;
  const hiddenLine = flash?.kind === 'wrong' ? colors.danger : colors.textFaint;

  return (
    <Animated.View
      accessible
      accessibilityRole="image"
      accessibilityLabel={`Movie title with ${hiddenCount} hidden ${hiddenCount === 1 ? 'letter' : 'letters'}`}
      style={[styles.words, { columnGap: cell * 0.9, rowGap: SPACE[3] }, shakeStyle]}>
      {words.map((word, w) => (
        <View key={w} style={[styles.word, { gap }]}>
          {word.map((slot, i) => (
            <View
              key={i}
              style={[
                styles.slot,
                {
                  width: slot.punctuation ? cell * 0.5 : cell,
                  height: cell * 1.3,
                  borderBottomColor: slot.punctuation ? 'transparent' : slot.hidden ? hiddenLine : colors.accent,
                },
              ]}>
              {!slot.hidden && (
                // Keyed by the char so it mounts (and animates in) when revealed.
                <Animated.Text
                  key={slot.char}
                  entering={slot.punctuation ? undefined : ZoomIn.duration(300)}
                  maxFontSizeMultiplier={1}
                  style={[styles.char, { fontSize: cell * 1.15, lineHeight: cell * 1.25, color: charColor }]}>
                  {slot.char.toUpperCase()}
                </Animated.Text>
              )}
            </View>
          ))}
        </View>
      ))}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  words: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', alignItems: 'flex-end' },
  word: { flexDirection: 'row' },
  slot: { alignItems: 'center', justifyContent: 'flex-end', borderBottomWidth: 3 },
  char: { fontFamily: FONT.display, includeFontPadding: false, textAlign: 'center' },
});

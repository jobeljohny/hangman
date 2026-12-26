import { Binary } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { AppText } from '@/components/app-text';
import { RADIUS, SPACE, useAppTheme } from '@/theme';
import { HangmanFigure } from './hangman-figure';

/** The figure's viewBox is 200x230. */
const ASPECT = 230 / 200;
const SLOT = 28;
const SLOT_GAP = SPACE[1];
/** Between the figure and the misses: clear of the figure's outstretched arm. */
const MISSES_GAP = SPACE[5];
/** Between the digits badge and the gallows post (which has room to its left). */
const BADGE_GAP = SPACE[2];

/**
 * How the misses fit beside a figure of height `height`: one slot per life in a single column,
 * spilling into a balanced grid when the figure is too short for one.
 */
function missesGrid(count: number, height: number) {
  const fit = Math.max(1, Math.floor((height + SLOT_GAP) / (SLOT + SLOT_GAP)));
  const cols = Math.max(1, Math.ceil(count / fit));
  return { cols, perCol: Math.ceil(count / cols) };
}

const gridWidth = (cols: number) => cols * SLOT + (cols - 1) * SLOT_GAP;

/**
 * Figure size for the stage: the height left after the word (which can wrap to several lines),
 * capped so the misses column still fits beside it on narrow screens. The figure stays centred,
 * so both sides reserve the column's width.
 */
function gallowsFigureSize(opts: {
  stageWidth: number;
  stageHeight: number;
  wordHeight: number;
  lives: number;
  min: number;
  max: number;
}): number {
  const { stageWidth, stageHeight, wordHeight, lives, min, max } = opts;
  if (!stageHeight) return min;
  const byHeight = ((stageHeight - wordHeight - 3 * SPACE[3]) * 200) / 230;
  const { cols } = missesGrid(lives, byHeight * ASPECT);
  const byWidth = stageWidth ? stageWidth - 2 * (gridWidth(cols) + MISSES_GAP) : Infinity;
  return Math.round(Math.min(max, Math.max(min, Math.min(byHeight, byWidth))));
}

/**
 * Sizes the gallows from the measured stage and word. Until both are measured the figure would be
 * drawn at its minimum (its misses wrapped into a grid) and then jump to size, so the stage stays
 * hidden (`ready` false) for that first frame. Measure the stage even while the round loads.
 */
export function useGallowsLayout(opts: { lives: number; min: number; max: number }) {
  const [stage, setStage] = useState({ width: 0, height: 0 });
  const [wordHeight, setWordHeight] = useState(0);
  return {
    figureSize: gallowsFigureSize({ stageWidth: stage.width, stageHeight: stage.height, wordHeight, ...opts }),
    ready: stage.height > 0 && wordHeight > 0,
    onStageLayout: (e: LayoutChangeEvent) => setStage(e.nativeEvent.layout),
    onWordLayout: (e: LayoutChangeEvent) => setWordHeight(e.nativeEvent.layout.height),
  };
}

interface GallowsBoardProps {
  size: number;
  lives: number;
  maxLives: number;
  wrongKeys: readonly string[];
  hasDigit: boolean;
}

/**
 * The game's gallows: the figure, centred, with the digits badge on its left and the missed letters
 * on its right. Each life is a slot, so the column also shows how many misses are left.
 */
export function GallowsBoard({ size, lives, maxLives, wrongKeys, hasDigit }: GallowsBoardProps) {
  const { colors } = useAppTheme();
  const height = size * ASPECT;
  const slots = Math.max(maxLives, wrongKeys.length);
  const { cols, perCol } = missesGrid(slots, height);
  // Filled row by row (left to right, then down) when the slots form a grid.
  const columns = Array.from({ length: cols }, (_, c) =>
    Array.from({ length: perCol }, (_, r) => r * cols + c).filter((i) => i < slots),
  );

  return (
    <View style={{ width: size, height }}>
      {hasDigit && (
        <View style={[styles.badge, { backgroundColor: colors.accentSoft }]} accessibilityLabel="This title contains digits">
          <Binary size={14} color={colors.accent} />
          <AppText variant="caption" color="accent" style={styles.badgeText}>
            Digits
          </AppText>
        </View>
      )}
      <HangmanFigure wrong={maxLives - lives} max={maxLives} size={size} />
      <View
        style={styles.misses}
        accessible
        accessibilityLabel={
          wrongKeys.length ? `Wrong guesses: ${wrongKeys.map((k) => k.toUpperCase()).join(', ')}` : 'No wrong guesses yet'
        }>
        {columns.map((col, c) => (
          <View key={c} style={styles.column}>
            {col.map((i) => (
              <View key={i} style={styles.slot}>
                {wrongKeys[i] ? (
                  <Miss key={wrongKeys[i]} letter={wrongKeys[i]} />
                ) : (
                  <View style={[styles.empty, { backgroundColor: colors.border }]} />
                )}
              </View>
            ))}
          </View>
        ))}
      </View>
    </View>
  );
}

/**
 * A missed letter filling its slot. Pops in from 60% scale at full opacity rather than with a layout
 * `entering` animation, for the same reason as the word display's revealed letters: an interrupted
 * one could stay stuck invisible.
 */
function Miss({ letter }: { letter: string }) {
  const { colors } = useAppTheme();
  const scale = useSharedValue(0.6);
  useEffect(() => {
    scale.value = withTiming(1, { duration: 300, easing: Easing.out(Easing.back(2)) });
  }, [scale]);
  const popStyle = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  return (
    <Animated.View style={[styles.miss, { backgroundColor: colors.dangerSoft }, popStyle]}>
      <AppText variant="label" color="danger" style={styles.missText}>
        {letter.toUpperCase()}
      </AppText>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  badge: {
    position: 'absolute',
    top: SPACE[2],
    right: '100%',
    marginRight: BADGE_GAP,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACE[1],
    paddingHorizontal: SPACE[2],
    paddingVertical: 2,
    borderRadius: RADIUS.pill,
  },
  badgeText: { fontWeight: '600' },
  // Beside the figure, vertically centred on it.
  misses: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: '100%',
    marginLeft: MISSES_GAP,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SLOT_GAP,
  },
  column: { gap: SLOT_GAP },
  slot: { width: SLOT, height: SLOT },
  // A quiet placeholder: the misses left should not compete with the figure.
  empty: { flex: 1, borderRadius: RADIUS.sm, opacity: 0.5 },
  miss: { flex: 1, borderRadius: RADIUS.sm, alignItems: 'center', justifyContent: 'center' },
  missText: { fontWeight: '700' },
});

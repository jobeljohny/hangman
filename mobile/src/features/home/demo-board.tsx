import { useEffect, useState } from 'react';
import { AccessibilityInfo, StyleSheet, View } from 'react-native';
import Animated, { ZoomIn } from 'react-native-reanimated';

import { FONT, SPACE, useAppTheme } from '@/theme';

/** Decorative demo puzzles (same as the web title screen). */
const DEMO_TITLES = ['Casablanca', 'The Matrix', 'Jaws', 'Pulp Fiction', 'Inception', 'Star Wars'];
const STEP_MS = 650;
/** Extra ticks to hold the solved title before moving on. */
const HOLD_TICKS = 4;

/** The demo title at `tick`, letters revealed one at a time in a scattered but fixed order (web algorithm). */
function demoWords(tick: number) {
  let t = tick;
  let idx = 0;
  for (;;) {
    const len = DEMO_TITLES[idx % DEMO_TITLES.length]!.replace(/\s/g, '').length + HOLD_TICKS;
    if (t < len) break;
    t -= len;
    idx++;
  }
  const title = DEMO_TITLES[idx % DEMO_TITLES.length]!;
  const letters = [...title.replace(/\s/g, '')];
  const order = letters.map((_, i) => (i * 3) % letters.length);
  const stride = new Set(order).size === letters.length ? order : letters.map((_, i) => i);
  const revealed = new Set(stride.slice(0, t));
  let n = 0;
  return { key: idx, words: title.split(' ').map((word) => [...word].map((char) => ({ char: char.toUpperCase(), shown: revealed.has(n++) }))) };
}

/** Animated sample puzzle above the Play button. Static when the system asks to reduce motion. */
export function DemoBoard() {
  const { colors } = useAppTheme();
  const [tick, setTick] = useState(0);

  useEffect(() => {
    let id: ReturnType<typeof setInterval> | undefined;
    void AccessibilityInfo.isReduceMotionEnabled().then((reduce) => {
      if (!reduce) id = setInterval(() => setTick((n) => n + 1), STEP_MS);
    });
    return () => clearInterval(id);
  }, []);

  const { key, words } = demoWords(tick);
  return (
    <View style={styles.board} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {words.map((word, w) => (
        <View key={`${key}-${w}`} style={styles.word}>
          {word.map((slot, i) => (
            <View key={i} style={[styles.slot, { borderBottomColor: slot.shown ? colors.accent : colors.textFaint }]}>
              {slot.shown && (
                <Animated.Text entering={ZoomIn.duration(250)} maxFontSizeMultiplier={1} style={[styles.char, { color: colors.accent }]}>
                  {slot.char}
                </Animated.Text>
              )}
            </View>
          ))}
        </View>
      ))}
    </View>
  );
}

const CELL = 19;

const styles = StyleSheet.create({
  board: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', columnGap: SPACE[4], rowGap: SPACE[2], minHeight: CELL * 1.4 },
  word: { flexDirection: 'row', gap: 4 },
  slot: { width: CELL, height: CELL * 1.35, borderBottomWidth: 3, alignItems: 'center', justifyContent: 'flex-end' },
  char: { fontFamily: FONT.display, fontSize: CELL * 1.1, lineHeight: CELL * 1.2 },
});

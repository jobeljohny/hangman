import { Pressable, StyleSheet, View } from 'react-native';
import { KEYBOARD_ROWS } from '@hangman/shared';

import { AppText } from '@/components/app-text';
import { RADIUS, SPACE, useAppTheme } from '@/theme';

interface KeypadProps {
  showDigits: boolean;
  correctKeys: readonly string[];
  wrongKeys: readonly string[];
  pendingKeys: ReadonlySet<string>;
  disabled: boolean;
  onPress: (key: string) => void;
}

/** On-screen keyboard (QWERTY, digits row only for titles with digits). Reports presses; the session decides. */
export function Keypad({ showDigits, correctKeys, wrongKeys, pendingKeys, disabled, onPress }: KeypadProps) {
  const correct = new Set(correctKeys);
  const wrong = new Set(wrongKeys);
  const rows = showDigits ? [KEYBOARD_ROWS.digits, ...KEYBOARD_ROWS.letters] : KEYBOARD_ROWS.letters;

  return (
    <View style={styles.keypad}>
      {rows.map((row, r) => (
        <View key={r} style={styles.row}>
          {row.map((key) => {
            const state = correct.has(key) ? 'correct' : wrong.has(key) ? 'wrong' : 'idle';
            return (
              <Key
                key={key}
                label={key}
                state={state}
                disabled={disabled || state !== 'idle' || pendingKeys.has(key)}
                onPress={onPress}
              />
            );
          })}
        </View>
      ))}
    </View>
  );
}

interface KeyProps {
  label: string;
  state: 'idle' | 'correct' | 'wrong';
  disabled: boolean;
  onPress: (key: string) => void;
}

function Key({ label, state, disabled, onPress }: KeyProps) {
  const { colors } = useAppTheme();
  const look =
    state === 'correct'
      ? { bg: colors.successSoft, fg: 'success' as const, border: 'transparent' }
      : state === 'wrong'
        ? { bg: colors.dangerSoft, fg: 'danger' as const, border: 'transparent' }
        : { bg: colors.surfaceRaised, fg: 'text' as const, border: colors.borderStrong };

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label.toUpperCase()}
      accessibilityHint={state === 'correct' ? 'in the title' : state === 'wrong' ? 'not in the title' : undefined}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={() => onPress(label)}
      android_ripple={{ color: colors.accentSoft, borderless: false }}
      style={({ pressed }) => [
        styles.key,
        { backgroundColor: look.bg, borderColor: look.border },
        state === 'idle' && disabled && styles.dim,
        pressed && styles.pressed,
      ]}>
      <AppText
        variant="heading"
        color={look.fg}
        maxFontSizeMultiplier={1.2}
        style={[styles.label, state === 'wrong' && styles.struck]}>
        {label.toUpperCase()}
      </AppText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  keypad: { gap: SPACE[2], width: '100%' },
  row: { flexDirection: 'row', justifyContent: 'center', gap: 5 },
  key: {
    flex: 1,
    maxWidth: 44,
    height: 50,
    borderWidth: 1,
    borderRadius: RADIUS.sm,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  label: { fontSize: 16 },
  struck: { textDecorationLine: 'line-through' },
  dim: { opacity: 0.45 },
  pressed: { transform: [{ scale: 0.94 }] },
});

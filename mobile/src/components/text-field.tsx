import { StyleSheet, TextInput, View, type TextInputProps } from 'react-native';

import { AppText } from '@/components/app-text';
import { FONT, RADIUS, SPACE, useAppTheme } from '@/theme';

export interface FieldHint {
  kind: 'error' | 'info' | 'ok';
  text: string;
}

interface TextFieldProps extends Omit<TextInputProps, 'style'> {
  label: string;
  optional?: boolean;
  hint?: FieldHint | null;
}

const HINT_COLOR = { error: 'danger', info: 'textMuted', ok: 'success' } as const;

/** Labelled input with a hint line (always reserved, so the layout doesn't jump as messages change). */
export function TextField({ label, optional, hint, ...input }: TextFieldProps) {
  const { colors } = useAppTheme();
  return (
    <View style={styles.field}>
      <AppText variant="label" color="textMuted">
        {label}
        {optional && <AppText variant="label" color="textFaint">{'  (optional)'}</AppText>}
      </AppText>
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor={colors.textFaint}
        selectionColor={colors.accent}
        cursorColor={colors.accent}
        style={[
          styles.input,
          {
            color: colors.text,
            backgroundColor: colors.surfaceSunken,
            borderColor: hint?.kind === 'error' ? colors.danger : colors.border,
          },
        ]}
        {...input}
      />
      <AppText variant="caption" color={hint ? HINT_COLOR[hint.kind] : 'textMuted'} accessibilityLiveRegion="polite">
        {hint?.text ?? ' '}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  field: { gap: SPACE[1] },
  input: {
    minHeight: 52,
    borderWidth: 1,
    borderRadius: RADIUS.sm,
    paddingHorizontal: SPACE[3],
    fontFamily: FONT.body,
    fontSize: 16,
  },
});

import { StyleSheet, Text, type TextProps } from 'react-native';
import type { Palette } from '@hangman/shared';

import { FONT, useAppTheme } from '@/theme';

type Variant = 'display' | 'title' | 'heading' | 'body' | 'label' | 'caption';

export interface AppTextProps extends TextProps {
  variant?: Variant;
  color?: keyof Palette;
}

/** Themed text. Body copy scales with the system font size; display sizes are capped to keep layouts intact. */
export function AppText({ variant = 'body', color = 'text', style, ...rest }: AppTextProps) {
  const { colors } = useAppTheme();
  return (
    <Text
      maxFontSizeMultiplier={variant === 'display' || variant === 'title' ? 1.3 : undefined}
      style={[styles[variant], { color: colors[color] }, style]}
      {...rest}
    />
  );
}

const styles = StyleSheet.create({
  display: { fontFamily: FONT.display, fontSize: 56, lineHeight: 60, letterSpacing: 2 },
  title: { fontFamily: FONT.display, fontSize: 36, lineHeight: 40, letterSpacing: 1 },
  heading: { fontFamily: FONT.body, fontWeight: '600', fontSize: 18, lineHeight: 24 },
  body: { fontFamily: FONT.body, fontWeight: '400', fontSize: 16, lineHeight: 24 },
  label: { fontFamily: FONT.body, fontWeight: '500', fontSize: 14, lineHeight: 20 },
  caption: { fontFamily: FONT.body, fontWeight: '400', fontSize: 13, lineHeight: 18 },
});

import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { RADIUS, SPACE, useAppTheme } from '@/theme';

interface ButtonProps {
  label: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary';
  icon?: ReactNode;
  disabled?: boolean;
}

export function Button({ label, onPress, variant = 'primary', icon, disabled }: ButtonProps) {
  const { colors } = useAppTheme();
  const primary = variant === 'primary';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.base,
        primary
          ? { backgroundColor: colors.accent }
          : { backgroundColor: colors.surface, borderColor: colors.borderStrong, borderWidth: 1 },
        disabled && styles.disabled,
        pressed && { opacity: 0.85, transform: [{ scale: 0.98 }] },
      ]}>
      <View style={styles.row}>
        {icon}
        <AppText variant="heading" color={primary ? 'onAccent' : 'text'}>
          {label}
        </AppText>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    minHeight: 52,
    borderRadius: RADIUS.pill,
    paddingHorizontal: SPACE[5],
    justifyContent: 'center',
    overflow: 'hidden',
  },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: SPACE[2] },
  disabled: { opacity: 0.5 },
});

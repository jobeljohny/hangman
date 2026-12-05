import type { LucideIcon } from 'lucide-react-native';
import { ChevronRight } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { RADIUS, SPACE, useAppTheme } from '@/theme';

/** A titled group of rows, styled as one card. */
export function SettingsSection({ title, children }: { title: string; children: ReactNode }) {
  const { colors } = useAppTheme();
  return (
    <View style={styles.section}>
      <AppText variant="label" color="textMuted" style={styles.sectionTitle} accessibilityRole="header">
        {title.toUpperCase()}
      </AppText>
      <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>{children}</View>
    </View>
  );
}

interface SettingsRowProps {
  icon: LucideIcon;
  label: string;
  /** Right-hand text, e.g. the version number. */
  value?: string;
  onPress?: () => void;
  /** Custom right-hand content (switch, segmented control...). */
  children?: ReactNode;
  /** Destructive action (e.g. delete account). */
  danger?: boolean;
}

export function SettingsRow({ icon: Icon, label, value, onPress, children, danger }: SettingsRowProps) {
  const { colors } = useAppTheme();
  const content = (
    <>
      <Icon size={20} color={danger ? colors.danger : colors.textMuted} />
      <AppText style={styles.label} color={danger ? 'danger' : 'text'}>
        {label}
      </AppText>
      {value !== undefined && (
        <AppText variant="label" color="textMuted">
          {value}
        </AppText>
      )}
      {children}
      {onPress && <ChevronRight size={18} color={colors.textFaint} />}
    </>
  );
  return onPress ? (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.accentSoft }]}>
      {content}
    </Pressable>
  ) : (
    <View style={styles.row}>{content}</View>
  );
}

const styles = StyleSheet.create({
  section: { gap: SPACE[2] },
  sectionTitle: { paddingHorizontal: SPACE[1], letterSpacing: 1 },
  card: { borderRadius: RADIUS.md, borderWidth: 1, overflow: 'hidden' },
  row: {
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACE[3],
    paddingHorizontal: SPACE[4],
    paddingVertical: SPACE[2],
  },
  label: { flex: 1 },
});

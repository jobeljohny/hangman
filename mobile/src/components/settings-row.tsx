import type { LucideIcon } from 'lucide-react-native';
import { ChevronRight } from 'lucide-react-native';
import { Children, type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { FONT, SPACE, useAppTheme } from '@/theme';

/** A titled group of flat rows separated by hairlines (no card). */
export function SettingsSection({ title, children }: { title: string; children: ReactNode }) {
  const { colors } = useAppTheme();
  const rows = Children.toArray(children).filter(Boolean);
  return (
    <View style={styles.section}>
      <AppText color="accent" style={styles.sectionTitle} accessibilityRole="header">
        {title.toUpperCase()}
      </AppText>
      <View style={[styles.group, { borderColor: colors.border }]}>
        {rows.map((row, i) => (
          <View key={i} style={i > 0 && [styles.divider, { borderTopColor: colors.border }]}>
            {row}
          </View>
        ))}
      </View>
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
      <View style={[styles.badge, { backgroundColor: danger ? colors.dangerSoft : colors.accentSoft }]}>
        <Icon size={16} color={danger ? colors.danger : colors.accent} />
      </View>
      <AppText style={styles.label} color={danger ? 'danger' : 'text'}>
        {label}
      </AppText>
      {value !== undefined && (
        <AppText variant="label" color="textMuted">
          {value}
        </AppText>
      )}
      {children}
      {onPress && <ChevronRight size={16} color={colors.textFaint} />}
    </>
  );
  return onPress ? (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [styles.row, pressed && { opacity: 0.6 }]}>
      {content}
    </Pressable>
  ) : (
    <View style={styles.row}>{content}</View>
  );
}

const styles = StyleSheet.create({
  section: { gap: SPACE[1] },
  sectionTitle: { fontFamily: FONT.display, fontSize: 17, lineHeight: 22, letterSpacing: 1.6, paddingHorizontal: SPACE[1] },
  group: { borderTopWidth: StyleSheet.hairlineWidth },
  divider: { borderTopWidth: StyleSheet.hairlineWidth },
  row: {
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACE[3],
    paddingHorizontal: SPACE[1],
    paddingVertical: SPACE[2],
  },
  badge: { width: 32, height: 32, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  label: { flex: 1 },
});

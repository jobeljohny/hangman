import type { LucideIcon } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { SPACE, useAppTheme } from '@/theme';

/** Centered icon + message (+ optional action) for empty and error states. */
export function StateMessage({ icon: Icon, message, children }: { icon: LucideIcon; message: string; children?: ReactNode }) {
  const { colors } = useAppTheme();
  return (
    <View style={styles.root} accessibilityLiveRegion="polite">
      <Icon size={40} color={colors.textFaint} />
      <AppText color="textMuted" style={styles.text}>
        {message}
      </AppText>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { alignItems: 'center', justifyContent: 'center', gap: SPACE[3], paddingVertical: SPACE[7], paddingHorizontal: SPACE[4] },
  text: { textAlign: 'center' },
});

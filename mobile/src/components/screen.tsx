import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, View, type ViewStyle } from 'react-native';
import { SafeAreaView, type Edge } from 'react-native-safe-area-context';

import { SPACE, useAppTheme } from '@/theme';

interface ScreenProps {
  children: ReactNode;
  /** Wrap the content in a ScrollView (most screens). */
  scroll?: boolean;
  /** Inside the tabs only the top inset applies; the tab bar handles the bottom. */
  edges?: Edge[];
  contentStyle?: ViewStyle;
}

/** Screen container: theme background, safe-area insets (the app is edge-to-edge) and standard padding. */
export function Screen({ children, scroll = false, edges = ['top'], contentStyle }: ScreenProps) {
  const { colors } = useAppTheme();
  return (
    <SafeAreaView edges={edges} style={[styles.root, { backgroundColor: colors.bg }]}>
      {scroll ? (
        <ScrollView contentContainerStyle={[styles.content, contentStyle]}>{children}</ScrollView>
      ) : (
        <View style={[styles.content, styles.fill, contentStyle]}>{children}</View>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  fill: { flex: 1 },
  content: { padding: SPACE[4], gap: SPACE[4] },
});

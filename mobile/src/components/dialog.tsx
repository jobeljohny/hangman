import { Modal, Pressable, StyleSheet, View } from 'react-native';
import { create } from 'zustand';

import { AppText } from '@/components/app-text';
import { RADIUS, SPACE, useAppTheme } from '@/theme';

export interface DialogAction {
  label: string;
  onPress?: () => void;
  /** `cancel` is the quiet button (also used for back/backdrop dismissal); `destructive` is red. */
  style?: 'default' | 'cancel' | 'destructive';
}

interface DialogRequest {
  title: string;
  message?: string;
  actions: DialogAction[];
}

/** `current` stays set after closing so the content is still drawn during the fade-out. */
const useDialogStore = create<{ current: DialogRequest | null; visible: boolean }>(() => ({ current: null, visible: false }));

/** Themed replacement for `Alert.alert`: same call shape, rendered by `<DialogHost />`. */
export function showDialog(title: string, message?: string, actions: DialogAction[] = [{ label: 'OK' }]) {
  useDialogStore.setState({ current: { title, message, actions }, visible: true });
}

/** Two-button confirmation. Resolves nothing: pass the follow-up as `onConfirm`. */
export function confirmDialog(opts: {
  title: string;
  message?: string;
  confirmLabel: string;
  cancelLabel?: string;
  destructive?: boolean;
  onConfirm: () => void;
}) {
  showDialog(opts.title, opts.message, [
    { label: opts.cancelLabel ?? 'Cancel', style: 'cancel' },
    { label: opts.confirmLabel, style: opts.destructive ? 'destructive' : 'default', onPress: opts.onConfirm },
  ]);
}

/** Mount once at the app root. */
export function DialogHost() {
  const { colors } = useAppTheme();
  const shown = useDialogStore((s) => s.current);
  const visible = useDialogStore((s) => s.visible);

  const close = () => useDialogStore.setState({ visible: false });
  const cancel = shown?.actions.find((a) => a.style === 'cancel');
  const dismiss = () => {
    close();
    cancel?.onPress?.();
  };

  return (
    <Modal visible={visible} transparent animationType="fade" statusBarTranslucent navigationBarTranslucent onRequestClose={dismiss}>
      <Pressable accessibilityLabel="Dismiss" style={[styles.backdrop, { backgroundColor: colors.overlay }]} onPress={dismiss}>
        {shown && (
          <Pressable
            accessibilityRole="alert"
            style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}
            onPress={() => {}}>
            <AppText variant="heading" accessibilityRole="header">
              {shown.title}
            </AppText>
            {shown.message ? <AppText color="textMuted">{shown.message}</AppText> : null}
            <View style={styles.actions}>
              {shown.actions.map((a) => {
                const destructive = a.style === 'destructive';
                const quiet = a.style === 'cancel';
                return (
                  <Pressable
                    key={a.label}
                    accessibilityRole="button"
                    onPress={() => {
                      close();
                      a.onPress?.();
                    }}
                    style={({ pressed }) => [
                      styles.button,
                      quiet
                        ? { backgroundColor: colors.surfaceRaised, borderColor: colors.borderStrong, borderWidth: 1 }
                        : { backgroundColor: destructive ? colors.danger : colors.accent },
                      pressed && { opacity: 0.85 },
                    ]}>
                    <AppText variant="label" style={styles.buttonText} color={quiet ? 'text' : 'onAccent'}>
                      {a.label}
                    </AppText>
                  </Pressable>
                );
              })}
            </View>
          </Pressable>
        )}
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: SPACE[5] },
  card: {
    width: '100%',
    maxWidth: 400,
    gap: SPACE[2],
    padding: SPACE[5],
    borderRadius: RADIUS.lg,
    borderWidth: 1,
  },
  actions: { gap: SPACE[2], marginTop: SPACE[3] },
  button: { minHeight: 48, borderRadius: RADIUS.pill, alignItems: 'center', justifyContent: 'center', paddingHorizontal: SPACE[4] },
  buttonText: { fontWeight: '700', textAlign: 'center' },
});

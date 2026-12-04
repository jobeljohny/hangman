import { Lock, X } from 'lucide-react-native';
import { Modal, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { AchievementDef } from '@hangman/shared';

import { AppText } from '@/components/app-text';
import { CONTENT_ICONS } from '@/components/content-icons';
import { Meter } from '@/components/meter';
import { RADIUS, SPACE, useAppTheme } from '@/theme';

export interface AchievementDetail {
  def: AchievementDef;
  /** Epoch ms, or null while locked. */
  unlockedAt: number | null;
  progress: { value: number; target: number; ratio: number } | null;
}

/** Bottom sheet with one achievement's details. Back button and backdrop tap close it. */
export function AchievementSheet({ detail, onClose }: { detail: AchievementDetail | null; onClose: () => void }) {
  const { colors } = useAppTheme();
  const insets = useSafeAreaInsets();
  const Icon = detail ? CONTENT_ICONS[detail.def.icon] : null;
  const unlocked = detail?.unlockedAt != null;

  return (
    <Modal visible={!!detail} transparent animationType="slide" statusBarTranslucent navigationBarTranslucent onRequestClose={onClose}>
      <Pressable accessibilityLabel="Close" style={[StyleSheet.absoluteFill, { backgroundColor: colors.overlay }]} onPress={onClose} />
      {detail && Icon && (
        <View
          style={[
            styles.sheet,
            { backgroundColor: colors.surface, borderColor: colors.border, paddingBottom: insets.bottom + SPACE[5] },
          ]}>
          <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={onClose} hitSlop={12} style={styles.close}>
            <X size={22} color={colors.textMuted} />
          </Pressable>
          <View style={[styles.badge, { backgroundColor: unlocked ? colors.accentSoft : colors.surfaceSunken }]}>
            <Icon size={40} color={unlocked ? colors.accent : colors.textFaint} />
            {!unlocked && (
              <View style={[styles.lock, { backgroundColor: colors.surfaceRaised, borderColor: colors.border }]}>
                <Lock size={14} color={colors.textMuted} />
              </View>
            )}
          </View>
          <AppText variant="caption" color="accent" style={styles.cat}>
            {detail.def.cat.toUpperCase()}
          </AppText>
          <AppText variant="title" style={styles.center} accessibilityRole="header">
            {detail.def.title}
          </AppText>
          <AppText color="textMuted" style={styles.center}>
            {detail.def.desc}
          </AppText>

          {detail.unlockedAt != null ? (
            <AppText variant="label" color="success" style={styles.status}>
              Unlocked{' '}
              {new Date(detail.unlockedAt).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })}
            </AppText>
          ) : detail.progress ? (
            <View style={styles.progress}>
              <Meter ratio={detail.progress.ratio} label={`Progress towards ${detail.def.title}`} />
              <AppText variant="label" color="textMuted" style={styles.center}>
                {detail.progress.value.toLocaleString()} / {detail.progress.target.toLocaleString()}
              </AppText>
            </View>
          ) : (
            <AppText variant="label" color="textMuted" style={styles.status}>
              Locked. Keep playing!
            </AppText>
          )}
        </View>
      )}
    </Modal>
  );
}

const styles = StyleSheet.create({
  sheet: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    gap: SPACE[2],
    paddingTop: SPACE[6],
    paddingHorizontal: SPACE[5],
    borderTopLeftRadius: RADIUS.lg,
    borderTopRightRadius: RADIUS.lg,
    borderWidth: 1,
    borderBottomWidth: 0,
  },
  close: { position: 'absolute', top: SPACE[3], right: SPACE[3], width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  badge: { width: 88, height: 88, borderRadius: 44, alignItems: 'center', justifyContent: 'center' },
  lock: {
    position: 'absolute',
    right: 0,
    bottom: 0,
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cat: { fontWeight: '700', letterSpacing: 1.5, marginTop: SPACE[1] },
  center: { textAlign: 'center' },
  status: { marginTop: SPACE[2] },
  progress: { alignSelf: 'stretch', gap: SPACE[2], marginTop: SPACE[2] },
});

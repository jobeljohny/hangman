import { CircleUser, LogOut, RefreshCw, Trash2 } from 'lucide-react-native';
import { useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { confirmDialog } from '@/components/dialog';
import { SettingsRow, SettingsSection } from '@/components/settings-row';
import { GoogleIcon } from '@/components/google-icon';
import { useAuth } from '@/stores/auth';
import { SPACE, useAppTheme } from '@/theme';

/** Settings → Account: sign in with Google, or the signed-in account with sign out / delete. */
export function AccountSection() {
  const { colors } = useAppTheme();
  const { status, user, profile, signIn, signOut, retryProfile, deleteAccount } = useAuth();
  const [busy, setBusy] = useState(false);

  async function run(action: () => Promise<void>) {
    setBusy(true);
    try {
      await action();
    } finally {
      setBusy(false);
    }
  }

  function confirmDelete() {
    confirmDialog({
      title: 'Delete your account?',
      message:
        'This cannot be undone. You will be asked to confirm with Google, then your profile, stats, achievements and leaderboard entry will be erased.',
      confirmLabel: 'Delete',
      destructive: true,
      onConfirm: () => void run(deleteAccount),
    });
  }

  if (status === 'loading' || busy) {
    return (
      <SettingsSection title="Account">
        <View style={styles.center}>
          <ActivityIndicator color={colors.accent} />
        </View>
      </SettingsSection>
    );
  }

  if (status === 'guest') {
    return (
      <SettingsSection title="Account">
        <View style={styles.guest}>
          <AppText color="textMuted">Sign in to save your runs, track your stats and climb the leaderboard.</AppText>
          <Button label="Sign in with Google" variant="secondary" icon={<GoogleIcon size={20} />} onPress={() => void run(signIn)} />
        </View>
      </SettingsSection>
    );
  }

  return (
    <SettingsSection title="Account">
      {status === 'profileError' ? (
        <SettingsRow icon={RefreshCw} label="Couldn’t load your profile. Tap to retry" onPress={() => void run(retryProfile)} />
      ) : (
        <View style={styles.identity}>
          <CircleUser size={20} color={colors.textMuted} />
          <View style={styles.grow}>
            <AppText variant="heading">{profile?.username}</AppText>
            <AppText variant="caption" color="textMuted">
              {user?.email}
            </AppText>
          </View>
        </View>
      )}
      <SettingsRow icon={LogOut} label="Sign out" onPress={() => void run(signOut)} />
      <SettingsRow icon={Trash2} label="Delete account" danger onPress={confirmDelete} />
    </SettingsSection>
  );
}

const styles = StyleSheet.create({
  center: { minHeight: 72, alignItems: 'center', justifyContent: 'center' },
  guest: { paddingVertical: SPACE[3], paddingHorizontal: SPACE[1], gap: SPACE[3] },
  identity: { flexDirection: 'row', alignItems: 'center', gap: SPACE[3], paddingHorizontal: SPACE[1], paddingVertical: SPACE[3] },
  grow: { flex: 1 },
});

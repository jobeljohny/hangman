import { useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { Logo } from '@/components/logo';
import { TextField, type FieldHint } from '@/components/text-field';
import { useUsernameCheck, type UsernameCheckState } from '@/hooks/use-username-check';
import { notify } from '@/services/notify';
import { UsernameTakenError, suggestedNames, useAuth } from '@/stores/auth';
import { SPACE, useAppTheme } from '@/theme';

function usernameHint(check: UsernameCheckState, show: boolean): FieldHint | null {
  switch (check.kind) {
    case 'empty':
      return show ? { kind: 'error', text: 'Username is required' } : null;
    case 'invalid':
      return check.reason === 'RESERVED'
        ? { kind: 'error', text: 'That username is reserved' }
        : { kind: 'error', text: '3-20 characters: letters, numbers or underscores' };
    case 'checking':
      return { kind: 'info', text: 'Checking availability...' };
    case 'taken':
      return { kind: 'error', text: 'Username is not available' };
    case 'available':
      return { kind: 'ok', text: 'Username is available' };
    case 'unknown':
      return null;
  }
}

/**
 * Shown right after a first Google sign-in, until a username is chosen. The root layout makes it the
 * only route while the account has no profile, so it can't be skipped (system back leaves the app);
 * "Sign out instead" returns to guest mode.
 */
export default function UsernameScreen() {
  const { colors } = useAppTheme();
  const user = useAuth((s) => s.user);
  const completeProfile = useAuth((s) => s.completeProfile);
  const signOut = useAuth((s) => s.signOut);

  const [names] = useState(() => suggestedNames(user));
  const [username, setUsername] = useState('');
  const [firstName, setFirstName] = useState(names.firstName);
  const [lastName, setLastName] = useState(names.lastName);
  const [submitted, setSubmitted] = useState(false);
  const [busy, setBusy] = useState(false);
  /** Taken between the availability check and submit (race with another player). */
  const [takenOnSubmit, setTakenOnSubmit] = useState<string | null>(null);

  const remoteCheck = useUsernameCheck(username);
  const check: UsernameCheckState = takenOnSubmit === username ? { kind: 'taken' } : remoteCheck;
  const firstNameMissing = !firstName.trim();
  const canSubmit = (check.kind === 'available' || check.kind === 'unknown') && !firstNameMissing && !busy;

  async function save() {
    setSubmitted(true);
    if (!canSubmit) return;
    setBusy(true);
    try {
      await completeProfile(username, firstName.trim(), lastName.trim());
      // Status becomes signedIn → the root layout's guard returns to the tabs.
    } catch (err) {
      if (err instanceof UsernameTakenError) {
        setTakenOnSubmit(username);
        notify.usernameTaken();
      } else {
        notify.serverError();
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: colors.bg }]} edges={['top', 'bottom']}>
      <KeyboardAvoidingView style={styles.root} behavior="padding">
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <View style={styles.header}>
            <Logo size={40} />
            <AppText variant="title" accessibilityRole="header">
              Choose your username
            </AppText>
            <AppText color="textMuted">
              Signed in as <AppText style={styles.bold}>{user?.email ?? ''}</AppText>. Your username appears on the
              leaderboard instead of your email.
            </AppText>
          </View>

          <TextField
            label="Username"
            value={username}
            onChangeText={setUsername}
            placeholder="movie_buff"
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="username-new"
            maxLength={20}
            returnKeyType="next"
            hint={usernameHint(check, submitted)}
          />
          <TextField
            label="First name"
            value={firstName}
            onChangeText={setFirstName}
            autoComplete="name-given"
            textContentType="givenName"
            maxLength={50}
            hint={submitted && firstNameMissing ? { kind: 'error', text: 'Name is required' } : null}
          />
          <TextField
            label="Last name"
            optional
            value={lastName}
            onChangeText={setLastName}
            autoComplete="name-family"
            textContentType="familyName"
            maxLength={50}
            returnKeyType="done"
            onSubmitEditing={() => void save()}
          />

          {busy ? (
            <ActivityIndicator color={colors.accent} size="large" />
          ) : (
            <Button label="Save and continue" onPress={() => void save()} disabled={check.kind === 'checking'} />
          )}
          <Pressable accessibilityRole="button" onPress={() => void signOut()} style={styles.signOut} hitSlop={8}>
            <AppText variant="label" color="textMuted">
              Sign out instead
            </AppText>
          </Pressable>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  content: { padding: SPACE[4], gap: SPACE[3], flexGrow: 1, justifyContent: 'center' },
  header: { gap: SPACE[2], marginBottom: SPACE[2] },
  bold: { fontWeight: '600' },
  signOut: { alignSelf: 'center', minHeight: 48, justifyContent: 'center', paddingHorizontal: SPACE[4] },
});

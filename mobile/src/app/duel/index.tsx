import { router } from 'expo-router';
import { LogIn, Plus } from 'lucide-react-native';
import { useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  ApiError,
  DEFAULT_DUEL_ROUNDS,
  DUEL_ROUND_OPTIONS,
  MAX_DUEL_PLAYERS,
  ROOM_CODE_LENGTH,
  normalizeRoomCode,
  type DuelRounds,
} from '@hangman/shared';

import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { SegmentedControl } from '@/components/segmented-control';
import { TextField } from '@/components/text-field';
import { DuelAuthGate } from '@/features/duel/components/duel-auth-gate';
import { api } from '@/services/api';
import { notify } from '@/services/notify';
import { RADIUS, SPACE, useAppTheme } from '@/theme';

const ROUND_OPTIONS = DUEL_ROUND_OPTIONS.map((n) => ({ value: String(n) as `${DuelRounds}`, label: `${n} rounds` }));

/** `/duel`: create a room (pick 3 or 5 rounds) or join one by code (or a pasted invite link). */
export default function DuelEntryScreen() {
  const { colors } = useAppTheme();
  return (
    <SafeAreaView edges={['bottom']} style={[styles.root, { backgroundColor: colors.bg }]}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <AppText color="textMuted">
          Up to {MAX_DUEL_PLAYERS} players, the same movies at the same time. Fastest with the most lives left wins.
        </AppText>
        <DuelAuthGate>
          <CreateCard />
          <JoinCard />
        </DuelAuthGate>
      </ScrollView>
    </SafeAreaView>
  );
}

function CreateCard() {
  const { colors } = useAppTheme();
  const [rounds, setRounds] = useState<DuelRounds>(DEFAULT_DUEL_ROUNDS);
  const [busy, setBusy] = useState(false);

  async function create() {
    setBusy(true);
    try {
      const { code } = await api.createDuel({ rounds });
      router.replace({ pathname: '/duel/[code]', params: { code } });
    } catch (err) {
      if (err instanceof ApiError && err.code) notify.duelError(err.code);
      else notify.duelCreateFailed();
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
      <AppText variant="heading">Create a room</AppText>
      <SegmentedControl
        accessibilityLabel="Rounds"
        options={ROUND_OPTIONS}
        value={String(rounds) as `${DuelRounds}`}
        onChange={(v) => setRounds(Number(v) as DuelRounds)}
      />
      <Button
        label={busy ? 'Creating…' : 'Create room'}
        disabled={busy}
        icon={busy ? <ActivityIndicator size="small" color={colors.onAccent} /> : <Plus size={20} color={colors.onAccent} />}
        onPress={() => void create()}
      />
    </View>
  );
}

function JoinCard() {
  const { colors } = useAppTheme();
  const [value, setValue] = useState('');
  const [error, setError] = useState(false);

  function join() {
    const code = normalizeRoomCode(value);
    if (!code) {
      setError(true);
      notify.invalidRoomCode();
      return;
    }
    router.push({ pathname: '/duel/[code]', params: { code } });
  }

  return (
    <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
      <AppText variant="heading">Join a room</AppText>
      <TextField
        label="Room code or invite link"
        placeholder="K7QX2M"
        value={value}
        onChangeText={(text) => {
          setValue(text);
          setError(false);
        }}
        autoCapitalize="characters"
        autoCorrect={false}
        autoComplete="off"
        returnKeyType="go"
        onSubmitEditing={join}
        hint={error ? { kind: 'error', text: `Room codes are ${ROOM_CODE_LENGTH} letters and digits.` } : null}
      />
      <Button label="Join" variant="secondary" icon={<LogIn size={20} color={colors.text} />} disabled={!value.trim()} onPress={join} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  content: { padding: SPACE[4], gap: SPACE[4] },
  card: { borderWidth: 1, borderRadius: RADIUS.lg, padding: SPACE[4], gap: SPACE[3] },
});

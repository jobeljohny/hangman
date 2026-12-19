import { router } from 'expo-router';
import { Film, LogIn, Plus, Trophy, Users } from 'lucide-react-native';
import { useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, TextInput, View } from 'react-native';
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
import { DuelAuthGate } from '@/features/duel/components/duel-auth-gate';
import { Kicker } from '@/features/duel/components/duel-ui';
import { api } from '@/services/api';
import { notify } from '@/services/notify';
import { FONT, SPACE, useAppTheme } from '@/theme';

const ROUND_OPTIONS = DUEL_ROUND_OPTIONS.map((n) => ({ value: String(n) as `${DuelRounds}`, label: `${n} rounds` }));

/** `/duel`: create a room (pick 3 or 5 rounds) or join one by code (or a pasted invite link). */
export default function DuelEntryScreen() {
  const { colors } = useAppTheme();
  return (
    <SafeAreaView edges={['bottom']} style={[styles.root, { backgroundColor: colors.bg }]}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <AppText color="textMuted">Race your friends through the same movies, at the same time.</AppText>
        <DuelAuthGate>
          <CreateSection />
          <OrDivider />
          <JoinSection />
          <HowItWorks />
        </DuelAuthGate>
      </ScrollView>
    </SafeAreaView>
  );
}

function SectionHead({ kicker, title, sub }: { kicker: string; title: string; sub: string }) {
  return (
    <View style={styles.head}>
      <Kicker>{kicker}</Kicker>
      <AppText variant="title" accessibilityRole="header">
        {title}
      </AppText>
      <AppText variant="caption" color="textMuted">
        {sub}
      </AppText>
    </View>
  );
}

function CreateSection() {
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
    <View style={styles.section}>
      <SectionHead
        kicker="Host"
        title="Create a room"
        sub={`Pick the length, then share the code with up to ${MAX_DUEL_PLAYERS - 1} friends.`}
      />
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

function OrDivider() {
  const { colors } = useAppTheme();
  return (
    <View style={styles.or} importantForAccessibility="no-hide-descendants">
      <View style={[styles.line, { backgroundColor: colors.border }]} />
      <Kicker color="textFaint">or</Kicker>
      <View style={[styles.line, { backgroundColor: colors.border }]} />
    </View>
  );
}

function JoinSection() {
  const { colors } = useAppTheme();
  const [value, setValue] = useState('');
  const [error, setError] = useState(false);
  const [focused, setFocused] = useState(false);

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
    <View style={styles.section}>
      <SectionHead kicker="Guest" title="Join a room" sub="Got a code or an invite link from a friend? Paste it in." />
      {/* The code is typed onto a hangman-style underline. */}
      <TextInput
        accessibilityLabel="Room code or invite link"
        placeholder="K7QX2M"
        placeholderTextColor={colors.textFaint}
        value={value}
        onChangeText={(text) => {
          setValue(text);
          setError(false);
        }}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        autoCapitalize="characters"
        autoCorrect={false}
        autoComplete="off"
        returnKeyType="go"
        onSubmitEditing={join}
        maxFontSizeMultiplier={1.2}
        style={[
          styles.code,
          { color: colors.accent, borderBottomColor: error ? colors.danger : focused ? colors.accent : colors.borderStrong },
          value.length > ROOM_CODE_LENGTH + 2 && styles.codeLong,
        ]}
      />
      <AppText variant="caption" color={error ? 'danger' : 'textFaint'} style={styles.hint}>
        {error ? `Room codes are ${ROOM_CODE_LENGTH} letters and digits.` : ' '}
      </AppText>
      <Button label="Join" variant="secondary" icon={<LogIn size={20} color={colors.text} />} disabled={!value.trim()} onPress={join} />
    </View>
  );
}

const STEPS = [
  { icon: Users, title: `2 to ${MAX_DUEL_PLAYERS} players`, text: 'Everyone joins with the code' },
  { icon: Film, title: 'Same movies', text: 'Same 60 seconds, same six lives' },
  { icon: Trophy, title: 'Fastest wins', text: 'Points for speed and lives left' },
] as const;

function HowItWorks() {
  const { colors } = useAppTheme();
  return (
    <View style={[styles.how, { borderTopColor: colors.border }]} accessible accessibilityLabel="How a duel works">
      {STEPS.map(({ icon: Icon, title, text }) => (
        <View key={title} style={styles.step}>
          <View style={[styles.stepIcon, { backgroundColor: colors.accentSoft, borderColor: colors.accentSoft }]}>
            <Icon size={18} color={colors.accent} />
          </View>
          <View style={styles.stepText}>
            <AppText style={styles.stepTitle}>{title}</AppText>
            <AppText variant="caption" color="textMuted">
              {text}
            </AppText>
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  content: { padding: SPACE[4], gap: SPACE[5], paddingBottom: SPACE[7] },
  section: { gap: SPACE[3] },
  head: { gap: 2 },
  or: { flexDirection: 'row', alignItems: 'center', gap: SPACE[3] },
  line: { flex: 1, height: StyleSheet.hairlineWidth },
  code: {
    fontFamily: FONT.display,
    fontSize: 40,
    lineHeight: 46,
    letterSpacing: 10,
    textAlign: 'center',
    paddingVertical: SPACE[1],
    borderBottomWidth: 3,
  },
  codeLong: { fontSize: 20, lineHeight: 28, letterSpacing: 1 },
  hint: { textAlign: 'center', marginTop: -SPACE[2] },
  how: { gap: SPACE[3], paddingTop: SPACE[5], borderTopWidth: StyleSheet.hairlineWidth },
  step: { flexDirection: 'row', alignItems: 'center', gap: SPACE[3] },
  stepIcon: { width: 38, height: 38, borderRadius: 12, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  stepText: { flex: 1 },
  stepTitle: { fontFamily: FONT.display, fontSize: 19, lineHeight: 22, letterSpacing: 1 },
});

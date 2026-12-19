import { useKeepAwake } from 'expo-keep-awake';
import { router, useLocalSearchParams, usePreventRemove } from 'expo-router';
import { DoorOpen, House, RotateCcw, Swords } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Share, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  SITE_INFO,
  duelEndMessage,
  duelShareUrl,
  normalizeRoomCode,
  type DuelEvent,
  type DuelPhase,
  type DuelPlayer,
  type GuessFeedback as Feedback,
} from '@hangman/shared';

import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { confirmDialog } from '@/components/dialog';
import { StateMessage } from '@/components/state-message';
import { DuelAuthGate } from '@/features/duel/components/duel-auth-gate';
import { DuelFinal } from '@/features/duel/components/duel-final';
import { DuelLobby } from '@/features/duel/components/duel-lobby';
import { DuelReveal } from '@/features/duel/components/duel-reveal';
import { DuelRound } from '@/features/duel/components/duel-round';
import { DuelSplash } from '@/features/duel/components/duel-splash';
import { DuelStandings } from '@/features/duel/components/duel-standings';
import { useDuelSession } from '@/features/duel/use-duel-session';
import type { WordFlash } from '@/features/game/components/word-display';
import { cue, preloadGameSounds } from '@/features/game/feedback';
import { notify } from '@/services/notify';
import { queryClient, queryKeys } from '@/services/query-client';
import { useAuth } from '@/stores/auth';
import { SPACE, useAppTheme } from '@/theme';

/** Phases in which leaving costs the player the duel (asks first). */
const IN_DUEL: readonly DuelPhase[] = ['splash', 'playing', 'reveal', 'standings'];
const FLASH_MS = 600;
/** The server records duel stats as the duel ends; refetch a moment after. */
const STATS_REFRESH_DELAY_MS = 1_500;

/** Back to wherever the player came from; the home tab when the app was opened by an invite link. */
function exit() {
  if (router.canGoBack()) router.back();
  else router.replace('/');
}

/** `/duel/:code` (also opened by invite links): follows the room through lobby → splash → rounds → final. */
export default function DuelRoomScreen() {
  const { colors } = useAppTheme();
  const params = useLocalSearchParams<{ code: string }>();
  const code = normalizeRoomCode(params.code ?? '');
  const uid = useAuth((s) => (s.status === 'signedIn' ? (s.user?.uid ?? null) : null));

  return (
    <SafeAreaView edges={['top', 'bottom']} style={[styles.root, { backgroundColor: colors.bg }]}>
      {!code ? (
        <StateMessage icon={Swords} message="That's not a room code. Room codes are 6 letters and digits, like K7QX2M.">
          <Button label="Create or join a room" onPress={() => router.replace('/duel')} />
        </StateMessage>
      ) : (
        <DuelAuthGate>{uid && <DuelRoomView key={`${code}:${uid}`} code={code} uid={uid} />}</DuelAuthGate>
      )}
    </SafeAreaView>
  );
}

function DuelRoomView({ code, uid }: { code: string; uid: string }) {
  useKeepAwake();
  const { colors } = useAppTheme();
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [flash, setFlash] = useState<WordFlash | null>(null);

  useEffect(preloadGameSounds, []);

  const duel = useDuelSession(code, uid, onEvent);
  const { session, room, board, me, isHost, end, secondsLeft } = duel;

  function onEvent(event: DuelEvent) {
    switch (event.type) {
      case 'feedback': {
        const { kind } = event.feedback;
        setFeedback(event.feedback);
        setFlash({ kind: kind === 'correct' || kind === 'repeat-correct' ? 'correct' : 'wrong', id: Date.now() });
        if (kind === 'correct') cue('correct');
        else if (kind === 'wrong') cue('wrong');
        break;
      }
      case 'phase': {
        setFeedback(null);
        if (event.phase === 'final') {
          const result = session.getSnapshot().room?.result;
          cue(result && (result.winnerUid === uid || result.shared) ? 'win' : 'lose');
          setTimeout(() => void queryClient.invalidateQueries({ queryKey: queryKeys.me }), STATS_REFRESH_DELAY_MS);
        }
        break;
      }
      case 'error':
        notify.duelError(event.code);
        break;
      case 'ended':
        // The player left (counts as played once the duel started): stats may have changed.
        if (event.end.reason === 'left') void queryClient.invalidateQueries({ queryKey: queryKeys.me });
        break;
      case 'peer':
        break;
    }
  }

  // Clear the word flash after its animation.
  useEffect(() => {
    if (!flash) return;
    const t = setTimeout(() => setFlash(null), FLASH_MS);
    return () => clearTimeout(t);
  }, [flash]);

  // Leave once the server confirmed (the guard below is lifted by then: `end` is set).
  const left = end?.reason === 'left';
  useEffect(() => {
    if (left) exit();
  }, [left]);

  const phase = room?.phase;
  const inDuel = !!phase && IN_DUEL.includes(phase) && !end;
  // Mid-duel, back (system, gesture) asks first. In the lobby and on the final screen it just leaves.
  usePreventRemove(inDuel, () => confirmLeave());

  function confirmLeave() {
    confirmDialog({
      title: 'Leave the duel?',
      message: 'It counts as played, not won.',
      cancelLabel: 'Keep playing',
      confirmLabel: 'Leave',
      destructive: true,
      onConfirm: () => session.leave(),
    });
  }

  function leave() {
    if (inDuel) confirmLeave();
    else session.leave();
  }

  function share() {
    const url = duelShareUrl(SITE_INFO.url, room?.code ?? code);
    void Share.share({ message: `Join my Hangman duel! Room code ${room?.code ?? code}\n${url}` }).catch(() => undefined);
  }

  function press(key: string) {
    cue('tap');
    session.guess(key);
  }

  const playersById = new Map<string, DuelPlayer>((room?.players ?? []).map((p) => [p.uid, p]));

  if (end && !left) {
    return (
      <View style={styles.center}>
        <StateMessage icon={Swords} message={duelEndMessage(end.reason, end.error) ?? 'This room has closed.'}>
          <View style={styles.stateActions}>
            {end.reason === 'failed' && (
              <Button label="Try again" icon={<RotateCcw size={18} color={colors.onAccent} />} onPress={duel.restart} />
            )}
            <Button label="New duel" variant="secondary" onPress={() => router.replace('/duel')} />
            <Button label="Home" variant="secondary" icon={<House size={18} color={colors.text} />} onPress={() => router.dismissTo('/')} />
          </View>
        </StateMessage>
      </View>
    );
  }

  if (!room || left) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={colors.accent} accessibilityLabel="Joining the room" />
        <AppText color="textMuted">Joining room {code}…</AppText>
      </View>
    );
  }

  const reconnecting = duel.connection === 'reconnecting' && (
    <AppText variant="caption" color="textMuted" style={styles.reconnecting} accessibilityLiveRegion="polite">
      Reconnecting…
    </AppText>
  );

  if (room.phase === 'playing' && board) {
    return (
      <View style={styles.fill}>
        {reconnecting}
        <DuelRound
          round={room.round}
          rounds={room.rounds}
          board={board}
          me={me}
          opponents={room.players.filter((p) => p.uid !== uid)}
          secondsLeft={secondsLeft}
          pendingKeys={duel.pendingKeys}
          feedback={feedback}
          flash={flash}
          onPress={press}
        />
      </View>
    );
  }

  if (room.phase === 'splash') {
    return (
      <View style={styles.fill}>
        {reconnecting}
        <DuelSplash players={room.players} rounds={room.rounds} secondsLeft={secondsLeft} meUid={uid} />
        <LeaveLink onPress={leave} />
      </View>
    );
  }

  return (
    <ScrollView contentContainerStyle={styles.scroll}>
      {reconnecting}
      {room.phase === 'lobby' && (
        <DuelLobby
          room={room}
          meUid={uid}
          isHost={isHost}
          onConfigure={(rounds) => session.configure(rounds)}
          onStart={() => session.start()}
          onShare={share}
          onLeave={leave}
        />
      )}

      {room.phase === 'reveal' && room.reveal && (
        <>
          <DuelReveal reveal={room.reveal} rounds={room.rounds} players={playersById} meUid={uid} secondsLeft={secondsLeft} />
          <LeaveLink onPress={leave} />
        </>
      )}

      {room.phase === 'standings' && room.reveal && (
        <>
          <View style={styles.standingsHead}>
            <AppText variant="title" accessibilityRole="header">
              Standings
            </AppText>
            <AppText variant="caption" color="textMuted">
              after round {room.reveal.round} of {room.rounds}
            </AppText>
          </View>
          <DuelStandings standings={room.reveal.standings} players={playersById} meUid={uid} points={room.reveal.points} animate />
          <AppText variant="caption" color="textFaint" style={styles.next}>
            Round {room.round + 1} in {secondsLeft}…
          </AppText>
          <LeaveLink onPress={leave} />
        </>
      )}

      {room.phase === 'final' && room.result && (
        <DuelFinal
          result={room.result}
          players={playersById}
          meUid={uid}
          isHost={isHost}
          onRematch={() => session.rematch()}
          onLeave={leave}
        />
      )}
    </ScrollView>
  );
}

function LeaveLink({ onPress }: { onPress: () => void }) {
  const { colors } = useAppTheme();
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [styles.leave, pressed && { opacity: 0.6 }]}>
      <DoorOpen size={16} color={colors.textMuted} />
      <AppText variant="label" color="textMuted">
        Leave duel
      </AppText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  fill: { flex: 1, paddingHorizontal: SPACE[4], paddingTop: SPACE[3], paddingBottom: SPACE[3], gap: SPACE[2] },
  scroll: { flexGrow: 1, justifyContent: 'center', padding: SPACE[4], gap: SPACE[4] },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: SPACE[3], padding: SPACE[4] },
  stateActions: { alignSelf: 'stretch', gap: SPACE[3] },
  reconnecting: { textAlign: 'center' },
  standingsHead: { alignItems: 'center' },
  next: { textAlign: 'center' },
  leave: { alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: SPACE[2], padding: SPACE[3] },
});

import { Crown, DoorOpen, Play, Share2, WifiOff } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { DUEL_ROUND_OPTIONS, MAX_DUEL_PLAYERS, MIN_DUEL_PLAYERS, tierFor, type DuelRoom, type DuelRounds } from '@hangman/shared';

import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { CONTENT_ICONS } from '@/components/content-icons';
import { SegmentedControl } from '@/components/segmented-control';
import { FONT, RADIUS, SPACE, useAppTheme } from '@/theme';
import { DuelAvatar } from './duel-avatar';

interface DuelLobbyProps {
  room: DuelRoom;
  meUid: string;
  isHost: boolean;
  onConfigure: (rounds: DuelRounds) => void;
  onStart: () => void;
  onShare: () => void;
  onLeave: () => void;
}

const ROUND_OPTIONS = DUEL_ROUND_OPTIONS.map((n) => ({ value: String(n) as `${DuelRounds}`, label: `${n} rounds` }));

/** Waiting room: the code to share, who's in, and (for the host) rounds + start. */
export function DuelLobby({ room, meUid, isHost, onConfigure, onStart, onShare, onLeave }: DuelLobbyProps) {
  const { colors } = useAppTheme();
  const canStart = room.players.filter((p) => p.connected).length >= MIN_DUEL_PLAYERS;
  const emptySlots = Math.max(0, MAX_DUEL_PLAYERS - room.players.length);
  const card = { backgroundColor: colors.surface, borderColor: colors.border };

  return (
    <View style={styles.root}>
      <View style={[styles.card, styles.invite, card]}>
        <AppText variant="caption" color="textMuted" style={styles.cap}>
          ROOM CODE
        </AppText>
        <AppText selectable color="accent" accessibilityLabel={`Room code ${[...room.code].join(' ')}`} style={styles.code}>
          {room.code}
        </AppText>
        <Button label="Invite friends" variant="secondary" icon={<Share2 size={18} color={colors.text} />} onPress={onShare} />
      </View>

      <View style={styles.players}>
        <View style={styles.heading}>
          <AppText variant="heading">Players</AppText>
          <AppText color="textMuted">
            {room.players.length}/{MAX_DUEL_PLAYERS}
          </AppText>
        </View>
        {room.players.map((p) => {
          const tier = tierFor(p.roundsWon);
          const TierIcon = CONTENT_ICONS[tier.icon];
          const host = p.uid === room.hostUid;
          const rank = p.rank === null ? 'Unranked' : `#${p.rank}`;
          return (
            <Animated.View
              key={p.uid}
              entering={FadeInDown.duration(280)}
              accessible
              accessibilityLabel={`${p.username}${p.uid === meUid ? ' (you)' : ''}${host ? ', host' : ''}, ${tier.name}, ${rank}${p.connected ? '' : ', away'}`}
              style={[styles.player, card, p.uid === meUid && { borderColor: colors.accent }, !p.connected && styles.away]}>
              <DuelAvatar uid={p.uid} name={p.username} size={40} />
              <View style={styles.who}>
                <View style={styles.nameRow}>
                  <AppText numberOfLines={1} style={styles.name}>
                    {p.username}
                  </AppText>
                  {host && <Crown size={16} color={colors.accent} />}
                </View>
                <View style={styles.meta}>
                  <TierIcon size={13} color={colors.textMuted} />
                  <AppText variant="caption" color="textMuted">
                    {tier.name} · {rank}
                  </AppText>
                </View>
              </View>
              {!p.connected && (
                <View style={styles.meta}>
                  <WifiOff size={13} color={colors.textMuted} />
                  <AppText variant="caption" color="textMuted">
                    away
                  </AppText>
                </View>
              )}
            </Animated.View>
          );
        })}
        {Array.from({ length: emptySlots }, (_, i) => (
          <View key={i} style={[styles.player, styles.empty, { borderColor: colors.border }]}>
            <AppText variant="caption" color="textFaint">
              Waiting for a player…
            </AppText>
          </View>
        ))}
      </View>

      <View style={[styles.card, card]}>
        <AppText variant="caption" color="textMuted" style={styles.cap}>
          ROUNDS
        </AppText>
        {isHost ? (
          <>
            <SegmentedControl
              accessibilityLabel="Rounds"
              options={ROUND_OPTIONS}
              value={String(room.rounds) as `${DuelRounds}`}
              onChange={(v) => onConfigure(Number(v) as DuelRounds)}
            />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Start duel"
              accessibilityState={{ disabled: !canStart }}
              disabled={!canStart}
              onPress={onStart}
              style={({ pressed }) => [
                styles.start,
                { backgroundColor: colors.accent },
                !canStart && styles.disabled,
                pressed && { opacity: 0.85, transform: [{ scale: 0.98 }] },
              ]}>
              <Play size={18} color={colors.onAccent} fill={colors.onAccent} />
              <AppText color="onAccent" style={styles.startLabel}>
                START DUEL
              </AppText>
            </Pressable>
            {!canStart && (
              <AppText variant="caption" color="textMuted" style={styles.hint}>
                Share the code: you need at least {MIN_DUEL_PLAYERS} players.
              </AppText>
            )}
          </>
        ) : (
          <>
            <AppText variant="title">{room.rounds} rounds</AppText>
            <AppText variant="caption" color="textMuted">
              Waiting for the host to start…
            </AppText>
          </>
        )}
      </View>

      <Pressable accessibilityRole="button" onPress={onLeave} style={({ pressed }) => [styles.leave, pressed && { opacity: 0.6 }]}>
        <DoorOpen size={16} color={colors.textMuted} />
        <AppText variant="label" color="textMuted">
          Leave room
        </AppText>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: SPACE[4] },
  card: { borderWidth: 1, borderRadius: RADIUS.lg, padding: SPACE[4], gap: SPACE[3] },
  cap: { fontWeight: '600', letterSpacing: 1.5 },
  invite: { alignItems: 'center' },
  code: { fontFamily: FONT.display, fontSize: 52, lineHeight: 56, letterSpacing: 8, paddingLeft: 8 },
  players: { gap: SPACE[2] },
  heading: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  player: {
    minHeight: 60,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACE[3],
    paddingVertical: SPACE[2],
    paddingHorizontal: SPACE[3],
    borderWidth: 1,
    borderRadius: RADIUS.md,
  },
  away: { opacity: 0.5 },
  empty: { justifyContent: 'center', borderStyle: 'dashed' },
  who: { flex: 1, minWidth: 0 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: SPACE[1] },
  name: { flexShrink: 1, fontWeight: '600' },
  meta: { flexDirection: 'row', alignItems: 'center', gap: SPACE[1] },
  start: {
    minHeight: 52,
    borderRadius: RADIUS.pill,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACE[2],
  },
  startLabel: { fontFamily: FONT.display, fontSize: 24, lineHeight: 28, letterSpacing: 3, paddingTop: 2 },
  disabled: { opacity: 0.5 },
  hint: { textAlign: 'center' },
  leave: { alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: SPACE[2], padding: SPACE[3] },
});

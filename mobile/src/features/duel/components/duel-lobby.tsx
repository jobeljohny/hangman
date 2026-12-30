import { Crown, DoorOpen, Play, Share2, WifiOff } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { FadeInDown, FadeInRight } from 'react-native-reanimated';
import { DUEL_ROUND_OPTIONS, MAX_DUEL_PLAYERS, MIN_DUEL_PLAYERS, tierFor, type DuelRoom, type DuelRounds, formatRank } from '@hangman/shared';

import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { SegmentedControl } from '@/components/segmented-control';
import { FONT, RADIUS, SPACE, useAppTheme } from '@/theme';
import { DuelAvatar } from './duel-avatar';
import { Fade, Kicker, TierTag, YouTag } from './duel-ui';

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

/** Waiting room: the code on hangman slots, who's in, then (for the host) rounds + start. */
export function DuelLobby({ room, meUid, isHost, onConfigure, onStart, onShare, onLeave }: DuelLobbyProps) {
  const { colors } = useAppTheme();
  const canStart = room.players.filter((p) => p.connected).length >= MIN_DUEL_PLAYERS;
  const openSeats = MAX_DUEL_PLAYERS - room.players.length;

  return (
    <View style={styles.root}>
      <View style={styles.room}>
        <Kicker>Room code</Kicker>
        <View style={styles.code} accessible accessibilityLabel={`Room code ${[...room.code].join(' ')}`}>
          {[...room.code].map((ch, i) => (
            <Animated.View
              key={i}
              entering={FadeInDown.delay(i * 60).duration(350)}
              style={[styles.slot, { borderBottomColor: colors.accent }]}>
              <AppText color="accent" maxFontSizeMultiplier={1} style={styles.slotChar}>
                {ch}
              </AppText>
            </Animated.View>
          ))}
        </View>
        <Button label="Invite friends" variant="secondary" icon={<Share2 size={18} color={colors.text} />} onPress={onShare} />
      </View>

      <View>
        <View style={styles.playersHead}>
          <AppText variant="title" accessibilityRole="header">
            Players
          </AppText>
          <View style={styles.seats} accessible accessibilityLabel={`${room.players.length} of ${MAX_DUEL_PLAYERS} seats taken`}>
            {Array.from({ length: MAX_DUEL_PLAYERS }, (_, i) => (
              <View
                key={i}
                style={[
                  styles.seat,
                  i < room.players.length ? { backgroundColor: colors.accent } : { borderColor: colors.borderStrong, borderWidth: 1 },
                ]}
              />
            ))}
            <AppText color="textMuted" style={styles.seatCount}>
              {room.players.length}/{MAX_DUEL_PLAYERS}
            </AppText>
          </View>
        </View>

        {room.players.map((p) => {
          const me = p.uid === meUid;
          const host = p.uid === room.hostUid;
          const tier = tierFor(p.roundsWon);
          const rank = p.rank === null ? 'unranked' : `rank ${formatRank(p.rank)}`;
          return (
            <Animated.View
              key={p.uid}
              entering={FadeInRight.duration(280)}
              accessible
              accessibilityLabel={`${p.username}${me ? ' (you)' : ''}${host ? ', host' : ''}, ${tier.name}, ${rank}${p.connected ? '' : ', away'}`}
              style={[styles.player, { borderTopColor: colors.border }, !p.connected && styles.away]}>
              {me && <Fade color={colors.accent} opacity={0.14} />}
              <DuelAvatar uid={p.uid} name={p.username} size={44} />
              <View style={styles.who}>
                <View style={styles.nameRow}>
                  <AppText numberOfLines={1} style={styles.name}>
                    {p.username}
                  </AppText>
                  {host && <Crown size={15} color={colors.accent} />}
                  {me && <YouTag />}
                </View>
                <TierTag roundsWon={p.roundsWon} />
              </View>
              {p.connected ? (
                <View style={styles.rank}>
                  <AppText color="textFaint" style={styles.rankLabel}>
                    RANK
                  </AppText>
                  <AppText color={p.rank === null ? 'textFaint' : 'text'} style={styles.rankValue}>
                    {p.rank === null ? '—' : `#${formatRank(p.rank)}`}
                  </AppText>
                </View>
              ) : (
                <View style={styles.awayTag}>
                  <WifiOff size={13} color={colors.textMuted} />
                  <AppText variant="caption" color="textMuted">
                    away
                  </AppText>
                </View>
              )}
            </Animated.View>
          );
        })}
        {/* One open seat is hint enough; the counter shows the rest. */}
        {openSeats > 0 && (
          <View style={[styles.player, { borderTopColor: colors.border }]} importantForAccessibility="no-hide-descendants">
            <View style={[styles.ghost, { borderColor: colors.borderStrong }]} />
            <AppText variant="caption" color="textFaint">
              {openSeats === 1 ? 'One open seat' : `${openSeats} open seats`}
            </AppText>
          </View>
        )}
      </View>

      <View style={[styles.setup, { borderTopColor: colors.border }]}>
        <View style={styles.roundsRow}>
          <Kicker color="textMuted">Rounds</Kicker>
          {!isHost && (
            <AppText color="accent" style={styles.roundsValue}>
              {room.rounds}
            </AppText>
          )}
        </View>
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
            <AppText variant="caption" color="textMuted" style={styles.center}>
              {canStart ? 'Everyone in? The room locks once you start.' : `Share the code: you need at least ${MIN_DUEL_PLAYERS} players.`}
            </AppText>
          </>
        ) : (
          <View style={[styles.waiting, { backgroundColor: colors.accentSoft }]} accessibilityLiveRegion="polite">
            <AppText variant="label">Waiting for the host to start…</AppText>
          </View>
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
  root: { gap: SPACE[5] },
  room: { alignItems: 'center', gap: SPACE[3] },
  code: { flexDirection: 'row', gap: 7, marginBottom: SPACE[1] },
  slot: { width: 40, height: 54, borderBottomWidth: 3, alignItems: 'center', justifyContent: 'flex-end' },
  slotChar: { fontFamily: FONT.display, fontSize: 48, lineHeight: 50, includeFontPadding: false },
  playersHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingBottom: SPACE[2] },
  seats: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  seat: { width: 8, height: 8, borderRadius: 4 },
  seatCount: { fontFamily: FONT.display, fontSize: 20, lineHeight: 24, marginLeft: SPACE[2] },
  player: {
    minHeight: 66,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACE[3],
    paddingVertical: SPACE[2],
    paddingHorizontal: SPACE[2],
    borderTopWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  away: { opacity: 0.5 },
  who: { flex: 1, minWidth: 0, gap: 2 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: SPACE[2] },
  name: { flexShrink: 1, fontFamily: FONT.display, fontSize: 21, lineHeight: 24, letterSpacing: 0.8 },
  rank: { alignItems: 'flex-end' },
  rankLabel: { fontSize: 9, lineHeight: 11, fontWeight: '600', letterSpacing: 1.3 },
  rankValue: { fontFamily: FONT.display, fontSize: 24, lineHeight: 26, fontVariant: ['tabular-nums'] },
  awayTag: { flexDirection: 'row', alignItems: 'center', gap: SPACE[1] },
  ghost: { width: 44, height: 44, borderRadius: 22, borderWidth: 2, borderStyle: 'dashed' },
  setup: { gap: SPACE[3], paddingTop: SPACE[5], borderTopWidth: StyleSheet.hairlineWidth },
  roundsRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  roundsValue: { fontFamily: FONT.display, fontSize: 30, lineHeight: 32 },
  start: { minHeight: 54, borderRadius: RADIUS.pill, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: SPACE[2] },
  startLabel: { fontFamily: FONT.display, fontSize: 24, lineHeight: 28, letterSpacing: 3, paddingTop: 2 },
  disabled: { opacity: 0.5 },
  center: { textAlign: 'center' },
  waiting: { minHeight: 48, borderRadius: RADIUS.pill, alignItems: 'center', justifyContent: 'center', paddingHorizontal: SPACE[4] },
  leave: { alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: SPACE[2], padding: SPACE[3] },
});

import { Check, X } from 'lucide-react-native';
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  cancelAnimation,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import type { DuelPlayer } from '@hangman/shared';

import { AppText } from '@/components/app-text';
import { FONT, RADIUS, SPACE, useAppTheme } from '@/theme';
import { DuelAvatar } from './duel-avatar';

const AVATAR = 26;

type State = 'left' | 'away' | 'solved' | 'failed' | 'playing';

/** One visual state per pill: departed wins over everything, then being offline. */
function stateOf(p: DuelPlayer): State {
  if (p.status === 'left') return 'left';
  if (!p.connected) return 'away';
  if (p.status === 'solved' || p.status === 'failed') return p.status;
  return 'playing';
}

const SHORT: Record<State, string> = { left: 'LEFT', away: 'OFFLINE', solved: 'SOLVED', failed: 'OUT', playing: 'GUESSING…' };
const LABEL: Record<State, string> = {
  left: 'left the duel',
  away: 'disconnected',
  solved: 'solved it',
  failed: 'failed',
  playing: 'still playing',
};

/**
 * Opponents during a round: a pill per player with their state only (never their letters). Playing
 * players pulse, finished ones get a tick or a cross and a coloured edge, departed or offline ones fade.
 */
export function OpponentStrip({ players }: { players: readonly DuelPlayer[] }) {
  if (!players.length) return null;
  // 3+ opponents don't fit as pills on one row: avatar + name only, the state shows as the ring and badge.
  const compact = players.length >= 3;
  return (
    <View style={[styles.strip, compact && styles.stripCompact]}>
      {players.map((p) => (
        <Opponent key={p.uid} player={p} compact={compact} />
      ))}
    </View>
  );
}

function Opponent({ player: p, compact }: { player: DuelPlayer; compact: boolean }) {
  const { colors } = useAppTheme();
  const reduceMotion = useReducedMotion();
  const state = stateOf(p);
  const tone =
    state === 'solved' ? colors.success : state === 'failed' ? colors.danger : state === 'playing' ? colors.accent : colors.textFaint;
  const blinking = state === 'playing' && !reduceMotion;

  const opacity = useSharedValue(1);
  useEffect(() => {
    if (blinking) {
      opacity.value = withRepeat(withSequence(withTiming(0.35, { duration: 700 }), withTiming(1, { duration: 700 })), -1);
    } else {
      cancelAnimation(opacity);
      opacity.value = 1;
    }
  }, [blinking, opacity]);
  const pulse = useAnimatedStyle(() => ({ opacity: opacity.value }));

  return (
    <View
      accessible
      accessibilityLabel={`${p.username}: ${LABEL[state]}`}
      style={[
        compact
          ? styles.compact
          : [styles.pill, { backgroundColor: colors.surface, borderColor: state === 'playing' ? colors.border : tone }],
        (state === 'away' || state === 'left') && styles.faded,
      ]}>
      <View>
        <View style={[styles.ring, { borderColor: state === 'playing' ? 'transparent' : tone }]}>
          {state === 'playing' && <Animated.View style={[StyleSheet.absoluteFill, styles.pulse, { borderColor: colors.accent }, pulse]} />}
          <DuelAvatar uid={p.uid} name={p.username} size={AVATAR} />
        </View>
        {(state === 'solved' || state === 'failed') && (
          <View style={[styles.badge, { backgroundColor: tone, borderColor: colors.surface }]}>
            {state === 'solved' ? <Check size={9} color="#fff" strokeWidth={4} /> : <X size={9} color="#fff" strokeWidth={4} />}
          </View>
        )}
      </View>
      <View style={[styles.text, compact && styles.textCompact]}>
        <AppText
          numberOfLines={1}
          maxFontSizeMultiplier={1.2}
          style={[styles.name, compact && styles.nameCompact, state === 'left' && styles.struck]}>
          {p.username}
        </AppText>
        {!compact && (
          <AppText maxFontSizeMultiplier={1.2} style={[styles.status, { color: state === 'playing' ? colors.textMuted : tone }]}>
            {SHORT[state]}
          </AppText>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  strip: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: SPACE[2] },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACE[2],
    maxWidth: 160,
    paddingVertical: 3,
    paddingLeft: 3,
    paddingRight: SPACE[3],
    borderRadius: RADIUS.pill,
    borderWidth: 1,
  },
  stripCompact: { flexWrap: 'nowrap', gap: SPACE[3] },
  compact: { width: 60, alignItems: 'center', gap: 3 },
  textCompact: { alignSelf: 'stretch', alignItems: 'center' },
  nameCompact: { fontSize: 13, lineHeight: 15, textAlign: 'center' },
  faded: { opacity: 0.45 },
  ring: { borderRadius: (AVATAR + 6) / 2, borderWidth: 1.5, padding: 1.5 },
  pulse: { borderRadius: (AVATAR + 6) / 2, borderWidth: 1.5 },
  badge: {
    position: 'absolute',
    right: -4,
    bottom: -4,
    width: 16,
    height: 16,
    borderRadius: 8,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: { flexShrink: 1, minWidth: 0 },
  name: { fontFamily: FONT.display, fontSize: 16, lineHeight: 18, letterSpacing: 0.6 },
  struck: { textDecorationLine: 'line-through' },
  status: { fontSize: 8, lineHeight: 10, fontWeight: '700', letterSpacing: 1.1 },
});

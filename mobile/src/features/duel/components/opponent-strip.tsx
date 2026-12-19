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
import { SPACE, useAppTheme } from '@/theme';
import { DuelAvatar } from './duel-avatar';

const AVATAR = 36;

function label(p: DuelPlayer): string {
  if (p.status === 'left') return 'left the duel';
  if (!p.connected) return 'disconnected';
  if (p.status === 'solved') return 'solved it';
  if (p.status === 'failed') return 'failed';
  return 'still playing';
}

/**
 * Opponents during a round: avatar + state only (never their letters). Playing players blink softly,
 * finished ones get a tick or a cross, disconnected or departed players are dimmed.
 */
export function OpponentStrip({ players }: { players: readonly DuelPlayer[] }) {
  if (!players.length) return null;
  return (
    <View style={styles.strip}>
      {players.map((p) => (
        <Opponent key={p.uid} player={p} />
      ))}
    </View>
  );
}

function Opponent({ player: p }: { player: DuelPlayer }) {
  const { colors } = useAppTheme();
  const reduceMotion = useReducedMotion();
  const away = !p.connected || p.status === 'left';
  const blinking = p.status === 'playing' && !away && !reduceMotion;

  const opacity = useSharedValue(1);
  useEffect(() => {
    if (blinking) {
      opacity.value = withRepeat(withSequence(withTiming(0.45, { duration: 700 }), withTiming(1, { duration: 700 })), -1);
    } else {
      cancelAnimation(opacity);
      opacity.value = 1;
    }
  }, [blinking, opacity]);
  const blink = useAnimatedStyle(() => ({ opacity: opacity.value }));

  return (
    <View accessible accessibilityLabel={`${p.username}: ${label(p)}`} style={[styles.opponent, away && styles.away]}>
      <View>
        <Animated.View style={blink}>
          <DuelAvatar uid={p.uid} name={p.username} size={AVATAR} />
        </Animated.View>
        {p.status === 'solved' && (
          <View style={[styles.badge, { backgroundColor: colors.success, borderColor: colors.bg }]}>
            <Check size={11} color="#fff" strokeWidth={3.5} />
          </View>
        )}
        {p.status === 'failed' && (
          <View style={[styles.badge, { backgroundColor: colors.danger, borderColor: colors.bg }]}>
            <X size={11} color="#fff" strokeWidth={3.5} />
          </View>
        )}
      </View>
      <AppText variant="caption" color="textMuted" numberOfLines={1} maxFontSizeMultiplier={1.2} style={styles.name}>
        {p.username}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  strip: { flexDirection: 'row', justifyContent: 'center', gap: SPACE[3] },
  opponent: { alignItems: 'center', gap: 2, width: 60 },
  away: { opacity: 0.4 },
  badge: {
    position: 'absolute',
    right: -4,
    bottom: -4,
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  name: { fontSize: 11, lineHeight: 14, maxWidth: 60 },
});

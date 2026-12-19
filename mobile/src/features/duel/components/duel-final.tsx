import { Crown, DoorOpen, RotateCcw, Trophy } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';
import Animated, { ZoomIn } from 'react-native-reanimated';
import type { DuelPlayer, DuelResult } from '@hangman/shared';

import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { SPACE, useAppTheme } from '@/theme';
import { DuelAvatar } from './duel-avatar';
import { Kicker, MEDALS } from './duel-ui';
import { DuelStandings } from './duel-standings';

interface DuelFinalProps {
  result: DuelResult;
  players: ReadonlyMap<string, DuelPlayer>;
  meUid: string;
  isHost: boolean;
  onRematch: () => void;
  onLeave: () => void;
}

/** End of the duel: the winner crowned (or a shared win), final standings, rematch for the host. */
export function DuelFinal({ result, players, meUid, isHost, onRematch, onLeave }: DuelFinalProps) {
  const { colors } = useAppTheme();
  const winner = result.winnerUid ? (players.get(result.winnerUid) ?? null) : null;
  const place = result.standings.find((s) => s.uid === meUid) ?? null;
  const iWon = winner?.uid === meUid;

  const heading = winner ? (iWon ? 'You win!' : `${winner.username} wins!`) : result.shared ? 'Shared win!' : "That's a wrap";

  return (
    <View style={styles.root}>
      <Animated.View entering={ZoomIn.duration(550)} style={styles.champ} importantForAccessibility="no-hide-descendants">
        {winner ? (
          <>
            <View style={[styles.ring, { borderColor: colors.accent, shadowColor: colors.accent }]}>
              <DuelAvatar uid={winner.uid} name={winner.username} size={88} />
            </View>
            <View style={styles.crown}>
              <Crown size={38} color={MEDALS[1]} fill={`${MEDALS[1]}55`} />
            </View>
          </>
        ) : (
          <Trophy size={64} color={result.shared ? colors.accent : colors.textFaint} strokeWidth={1.5} />
        )}
      </Animated.View>
      <Kicker>Duel over</Kicker>
      <AppText variant="display" accessibilityRole="header" style={styles.heading}>
        {heading}
      </AppText>
      {result.shared && !winner && (
        <AppText color="textMuted" style={styles.note}>
          A tie for first: nobody gets the duel win.
        </AppText>
      )}
      {place && (place.rank !== 1 || place.left) && (
        <AppText color="textMuted" style={styles.note}>
          You finished #{place.rank} with {place.score} points.
        </AppText>
      )}

      <DuelStandings standings={result.standings} players={players} meUid={meUid} animate />

      <View style={styles.actions}>
        {isHost ? (
          <Button label="Rematch" icon={<RotateCcw size={18} color={colors.onAccent} />} onPress={onRematch} />
        ) : (
          <AppText color="textMuted" style={styles.note}>
            Waiting for the host to start a rematch…
          </AppText>
        )}
        <Button label="Leave" variant="secondary" icon={<DoorOpen size={18} color={colors.text} />} onPress={onLeave} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { alignItems: 'center', gap: SPACE[3] },
  champ: { paddingTop: SPACE[5], marginBottom: SPACE[1], alignItems: 'center' },
  ring: { borderRadius: 50, borderWidth: 2, padding: 4, elevation: 12, shadowOpacity: 0.6, shadowRadius: 20 },
  crown: { position: 'absolute', top: 0, transform: [{ rotate: '-12deg' }, { translateX: -6 }] },
  heading: { textAlign: 'center', marginTop: -SPACE[2] },
  note: { textAlign: 'center' },
  actions: { alignSelf: 'stretch', gap: SPACE[3], marginTop: SPACE[2] },
});

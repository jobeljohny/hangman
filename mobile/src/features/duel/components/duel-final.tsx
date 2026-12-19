import { DoorOpen, RotateCcw, Trophy } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';
import Animated, { ZoomIn } from 'react-native-reanimated';
import type { DuelPlayer, DuelResult } from '@hangman/shared';

import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { SPACE, useAppTheme } from '@/theme';
import { DuelStandings } from './duel-standings';

interface DuelFinalProps {
  result: DuelResult;
  players: ReadonlyMap<string, DuelPlayer>;
  meUid: string;
  isHost: boolean;
  onRematch: () => void;
  onLeave: () => void;
}

/** End of the duel: the winner (or a shared win), final standings, rematch for the host. */
export function DuelFinal({ result, players, meUid, isHost, onRematch, onLeave }: DuelFinalProps) {
  const { colors } = useAppTheme();
  const winner = result.winnerUid ? (players.get(result.winnerUid) ?? null) : null;
  const place = result.standings.find((s) => s.uid === meUid) ?? null;
  const iWon = winner?.uid === meUid;

  const heading = winner ? (iWon ? 'You win!' : `${winner.username} wins!`) : result.shared ? 'Shared win!' : 'Duel over';

  return (
    <View style={styles.root}>
      <Animated.View entering={ZoomIn.duration(500)}>
        <Trophy size={64} color={iWon || result.shared ? colors.accent : colors.textFaint} strokeWidth={1.5} />
      </Animated.View>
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
  heading: { textAlign: 'center' },
  note: { textAlign: 'center' },
  actions: { alignSelf: 'stretch', gap: SPACE[3], marginTop: SPACE[2] },
});

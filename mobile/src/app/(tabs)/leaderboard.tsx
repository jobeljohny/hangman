import { useQuery } from '@tanstack/react-query';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { tierFor } from '@hangman/shared';

import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { Screen } from '@/components/screen';
import { ENV, IS_DEV_VARIANT } from '@/config/env';
import { api } from '@/services/api';
import { queryKeys } from '@/services/query-client';
import { RADIUS, SPACE, useAppTheme } from '@/theme';

/**
 * P1: proves the shared API client + networking end to end with a plain top-10 list.
 * P4 replaces this with the real leaderboard (FlatList, pull-to-refresh, own row).
 */
export default function LeaderboardScreen() {
  const { colors } = useAppTheme();
  const { data, error, isPending, refetch } = useQuery({ queryKey: queryKeys.leaderboard, queryFn: api.getLeaderboard });

  return (
    <Screen scroll>
      <AppText variant="title">Leaderboard</AppText>
      {isPending && <ActivityIndicator color={colors.accent} />}
      {error && (
        <View style={styles.gap}>
          <AppText color="danger">Couldn’t load the leaderboard.</AppText>
          {IS_DEV_VARIANT && <AppText variant="caption" color="textFaint">{`${String(error)}\n${ENV.apiUrl}`}</AppText>}
          <Button label="Retry" variant="secondary" onPress={() => void refetch()} />
        </View>
      )}
      {data?.slice(0, 10).map((e, i) => (
        <View key={e.username} style={[styles.row, { backgroundColor: colors.surface }]}>
          <AppText variant="heading" color="accent" style={styles.pos}>
            {i + 1}
          </AppText>
          <View style={styles.grow}>
            <AppText variant="heading">{e.username}</AppText>
            <AppText variant="caption" color="textMuted">
              {tierFor(e.roundsWon).name}
            </AppText>
          </View>
          <AppText variant="heading">{e.highscore}</AppText>
        </View>
      ))}
    </Screen>
  );
}

const styles = StyleSheet.create({
  gap: { gap: SPACE[3] },
  row: { flexDirection: 'row', alignItems: 'center', gap: SPACE[3], padding: SPACE[3], borderRadius: RADIUS.md },
  pos: { width: 28, textAlign: 'center' },
  grow: { flex: 1 },
});

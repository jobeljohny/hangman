import { Crown, RefreshCw, ServerCrash, Trophy } from 'lucide-react-native';
import { ActivityIndicator, FlatList, RefreshControl, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { tierFor } from '@hangman/shared';

import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { StateMessage } from '@/components/state-message';
import { LeaderboardRow, type RankedEntry } from '@/features/leaderboard/leaderboard-row';
import { Podium } from '@/features/leaderboard/podium';
import { useLeaderboard, useMyStats } from '@/services/queries';
import { useAuth } from '@/stores/auth';
import { SPACE, useAppTheme } from '@/theme';

type Item = { kind: 'entry'; entry: RankedEntry } | { kind: 'gap' };

/** Top players by highscore, with the signed-in player's own standing even outside the top list. */
export default function LeaderboardScreen() {
  const { colors } = useAppTheme();
  const me = useAuth((s) => s.profile?.username ?? null);
  const board = useLeaderboard();
  const mine = useMyStats();

  const rows: RankedEntry[] = (board.data ?? []).map((e, i) => ({ ...e, pos: i + 1 }));
  const meOnBoard = rows.some((r) => r.username === me);
  const myEntry: RankedEntry | null = mine.data ? { ...mine.data.statistics, pos: mine.data.rank } : null;

  const items: Item[] = rows.slice(3).map((entry) => ({ kind: 'entry', entry }));
  if (myEntry && !meOnBoard && myEntry.highscore > 0) items.push({ kind: 'gap' }, { kind: 'entry', entry: myEntry });

  const refreshing = board.isRefetching || mine.isRefetching;
  const refresh = () => {
    void board.refetch();
    if (mine.isEnabled) void mine.refetch();
  };

  const header = (
    <View style={styles.header}>
      <View style={styles.titleRow}>
        <Crown size={28} color={colors.accent} />
        <AppText variant="title" accessibilityRole="header">
          Leaderboard
        </AppText>
      </View>
      {myEntry && (
        <AppText color="textMuted">
          You&apos;re <AppText style={styles.strong}>#{myEntry.pos}</AppText> with{' '}
          <AppText style={styles.strong}>{myEntry.highscore}</AppText> pts · {tierFor(myEntry.roundsWon).name}
        </AppText>
      )}
      {rows.length > 0 && <Podium top={rows.slice(0, 3)} me={me} />}
    </View>
  );

  return (
    <SafeAreaView edges={['top']} style={[styles.root, { backgroundColor: colors.bg }]}>
      {board.isPending ? (
        <View style={styles.content}>
          {header}
          <ActivityIndicator style={styles.loading} color={colors.accent} size="large" />
        </View>
      ) : board.isError ? (
        <View style={styles.content}>
          {header}
          <StateMessage icon={ServerCrash} message="The leaderboard is unavailable right now.">
            <Button label="Try again" variant="secondary" icon={<RefreshCw size={18} color={colors.text} />} onPress={refresh} />
          </StateMessage>
        </View>
      ) : (
        <FlatList
          data={items}
          keyExtractor={(item, i) => (item.kind === 'gap' ? 'gap' : `${item.entry.pos}-${item.entry.username}-${i}`)}
          ListHeaderComponent={header}
          ListEmptyComponent={rows.length === 0 ? <StateMessage icon={Trophy} message="No scores yet. Be the first on the board!" /> : undefined}
          renderItem={({ item }) =>
            item.kind === 'gap' ? (
              <AppText color="textFaint" style={styles.gap} importantForAccessibility="no">
                ···
              </AppText>
            ) : (
              <LeaderboardRow entry={item.entry} isMe={item.entry.username === me} />
            )
          }
          contentContainerStyle={styles.content}
          ItemSeparatorComponent={Separator}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={refresh} colors={[colors.accent]} progressBackgroundColor={colors.surface} />
          }
        />
      )}
    </SafeAreaView>
  );
}

const Separator = () => <View style={styles.separator} />;

const styles = StyleSheet.create({
  root: { flex: 1 },
  content: { padding: SPACE[4], paddingBottom: SPACE[6] },
  header: { gap: SPACE[3], marginBottom: SPACE[4], paddingHorizontal: 0 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: SPACE[2] },
  strong: { fontWeight: '700' },
  loading: { marginTop: SPACE[6] },
  separator: { height: SPACE[2] },
  gap: { textAlign: 'center', letterSpacing: 4 },
});

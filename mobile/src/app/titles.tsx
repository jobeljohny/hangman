import { Lock } from 'lucide-react-native';
import { ActivityIndicator, FlatList, StyleSheet, View } from 'react-native';
import { TIERS, tierIndexFor, type Tier } from '@hangman/shared';

import { AppText } from '@/components/app-text';
import { CONTENT_ICONS } from '@/components/content-icons';
import { Meter } from '@/components/meter';
import { useMyStats } from '@/services/queries';
import { RADIUS, SPACE, useAppTheme } from '@/theme';

const ROW_HEIGHT = 84;
const HEADER_HEIGHT = 64;

/** All titles with the player's progress, scrolled to the current one (pushed from the Stats tab). */
export default function TitlesScreen() {
  const { colors } = useAppTheme();
  const stats = useMyStats();

  if (!stats.data) {
    return (
      <View style={[styles.root, styles.center, { backgroundColor: colors.bg }]}>
        <ActivityIndicator color={colors.accent} size="large" />
      </View>
    );
  }

  const roundsWon = stats.data.statistics.roundsWon;
  const current = tierIndexFor(roundsWon);
  const reached = current + 1;

  return (
    <FlatList
      style={[styles.root, { backgroundColor: colors.bg }]}
      contentContainerStyle={styles.content}
      data={TIERS as readonly Tier[]}
      keyExtractor={(t) => t.name}
      initialScrollIndex={Math.max(0, current - 2)}
      getItemLayout={(_, index) => ({ length: ROW_HEIGHT, offset: HEADER_HEIGHT + ROW_HEIGHT * index, index })}
      ListHeaderComponent={
        <View style={styles.header}>
          <AppText color="textMuted" style={styles.centerText}>
            {reached} of {TIERS.length} unlocked · earned by total rounds won
          </AppText>
          <Meter ratio={reached / TIERS.length} label="Titles unlocked" height={6} />
        </View>
      }
      renderItem={({ item, index }) => (
        <TierRow tier={item} reached={roundsWon >= item.min} isCurrent={index === current} />
      )}
    />
  );
}


function TierRow({ tier, reached, isCurrent }: { tier: Tier; reached: boolean; isCurrent: boolean }) {
  const { colors } = useAppTheme();
  const Icon = CONTENT_ICONS[tier.icon];
  return (
    <View
      accessible
      accessibilityLabel={`${tier.name}, ${reached ? 'unlocked' : 'locked'}${isCurrent ? ', your current title' : ''}. ${tier.joke}. Requires ${tier.min} wins.`}
      style={[
        styles.row,
        {
          backgroundColor: isCurrent ? colors.accentSoft : colors.surface,
          borderColor: isCurrent ? colors.accent : colors.border,
          opacity: reached ? 1 : 0.6,
        },
      ]}>
      <View style={[styles.badge, { backgroundColor: reached ? colors.accentSoft : colors.surfaceSunken }]}>
        {reached ? <Icon size={22} color={colors.accent} /> : <Lock size={18} color={colors.textFaint} />}
      </View>
      <View style={styles.text}>
        <View style={styles.nameRow}>
          <AppText variant="heading">{tier.name}</AppText>
          {isCurrent && (
            <AppText variant="caption" color="accent" style={styles.here}>
              You are here
            </AppText>
          )}
        </View>
        <AppText variant="caption" color="textMuted" numberOfLines={2}>
          {tier.joke}
        </AppText>
      </View>
      <View style={styles.req}>
        <AppText variant="heading">{tier.min.toLocaleString()}</AppText>
        <AppText variant="caption" color="textFaint">
          wins
        </AppText>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  center: { alignItems: 'center', justifyContent: 'center' },
  content: { padding: SPACE[4] },
  header: { height: HEADER_HEIGHT, gap: SPACE[2], justifyContent: 'center' },
  centerText: { textAlign: 'center' },
  row: {
    height: ROW_HEIGHT - SPACE[2],
    marginBottom: SPACE[2],
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACE[3],
    paddingHorizontal: SPACE[3],
    borderWidth: 1,
    borderRadius: RADIUS.md,
  },
  badge: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  text: { flex: 1, gap: 2 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: SPACE[2] },
  here: { fontWeight: '700', fontStyle: 'italic' },
  req: { alignItems: 'flex-end' },
});

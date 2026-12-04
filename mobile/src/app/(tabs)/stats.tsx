import { BarChart3, RefreshCw, ServerCrash } from 'lucide-react-native';
import { ActivityIndicator, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { GoogleIcon } from '@/components/google-icon';
import { StateMessage } from '@/components/state-message';
import { AchievementsSection } from '@/features/stats/achievements-section';
import { ProfileHeader } from '@/features/stats/profile-header';
import { StatsCards } from '@/features/stats/stats-cards';
import { useMyAchievements, useMyStats } from '@/services/queries';
import { useAuth } from '@/stores/auth';
import { SPACE, useAppTheme } from '@/theme';

/** The signed-in player's stats, titles and achievements. Guests get a sign-in prompt. */
export default function StatsScreen() {
  const { colors } = useAppTheme();
  const status = useAuth((s) => s.status);
  const signIn = useAuth((s) => s.signIn);
  const retryProfile = useAuth((s) => s.retryProfile);
  const stats = useMyStats();
  const achievements = useMyAchievements();

  const refresh = () => {
    void stats.refetch();
    void achievements.refetch();
  };

  let body;
  if (status === 'loading') {
    body = <ActivityIndicator style={styles.loading} color={colors.accent} size="large" />;
  } else if (status === 'guest') {
    body = (
      <StateMessage icon={BarChart3} message="Sign in to save your runs and see your stats, titles and achievements.">
        <Button label="Sign in with Google" variant="secondary" icon={<GoogleIcon size={20} />} onPress={() => void signIn()} />
      </StateMessage>
    );
  } else if (status === 'profileError') {
    body = (
      <StateMessage icon={ServerCrash} message="We couldn't load your profile.">
        <Button label="Try again" variant="secondary" icon={<RefreshCw size={18} color={colors.text} />} onPress={() => void retryProfile()} />
      </StateMessage>
    );
  } else if (stats.isPending) {
    body = <ActivityIndicator style={styles.loading} color={colors.accent} size="large" />;
  } else if (stats.isError) {
    body = (
      <StateMessage icon={ServerCrash} message="We couldn't load your stats.">
        <Button label="Try again" variant="secondary" icon={<RefreshCw size={18} color={colors.text} />} onPress={refresh} />
      </StateMessage>
    );
  } else {
    const data = stats.data;
    body = (
      <View style={styles.sections}>
        <ProfileHeader stats={data.statistics} />
        <StatsCards data={data} />
        <AchievementsSection stats={data.statistics} unlocked={achievements.data} error={achievements.isError} />
      </View>
    );
  }

  return (
    <SafeAreaView edges={['top']} style={[styles.root, { backgroundColor: colors.bg }]}>
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          status === 'signedIn' ? (
            <RefreshControl
              refreshing={stats.isRefetching || achievements.isRefetching}
              onRefresh={refresh}
              colors={[colors.accent]}
              progressBackgroundColor={colors.surface}
            />
          ) : undefined
        }>
        {status !== 'signedIn' && (
          <AppText variant="title" accessibilityRole="header">
            Stats
          </AppText>
        )}
        {body}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  content: { padding: SPACE[4], paddingBottom: SPACE[6], gap: SPACE[4], flexGrow: 1 },
  sections: { gap: SPACE[5] },
  loading: { marginTop: SPACE[7] },
});

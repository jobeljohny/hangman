import { Tabs } from 'expo-router/js-tabs';

import { GameTabBar } from '@/components/game-tab-bar';
import { useAppTheme } from '@/theme';

/**
 * Bottom navigation. A JS tab bar (not NativeTabs) so it can use the game's display font and
 * letter-slot underline; see components/game-tab-bar.tsx.
 */
export default function TabsLayout() {
  const { colors } = useAppTheme();
  return (
    <Tabs
      tabBar={(props) => <GameTabBar {...props} />}
      screenOptions={{
        headerShown: false,
        animation: 'fade',
        sceneStyle: { backgroundColor: colors.bg },
      }}>
      <Tabs.Screen name="index" options={{ title: 'Home' }} />
      <Tabs.Screen name="leaderboard" options={{ title: 'Leaderboard' }} />
      <Tabs.Screen name="stats" options={{ title: 'Stats' }} />
      <Tabs.Screen name="settings" options={{ title: 'Settings' }} />
    </Tabs>
  );
}

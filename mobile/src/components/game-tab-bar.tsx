import * as Haptics from 'expo-haptics';
import type { BottomTabBarProps } from 'expo-router/js-tabs';
import { ChartNoAxesColumnIncreasing, House, SlidersHorizontal, Trophy, type LucideIcon } from 'lucide-react-native';
import { useEffect } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { AppText } from '@/components/app-text';
import { useSettings } from '@/stores/settings';
import { DURATION, FONT, SPACE, useAppTheme } from '@/theme';

/** Icon + display label per tab route (file name in app/(tabs)). */
const TABS: Record<string, { label: string; Icon: LucideIcon }> = {
  index: { label: 'Home', Icon: House },
  leaderboard: { label: 'Leaderboard', Icon: Trophy },
  stats: { label: 'Stats', Icon: ChartNoAxesColumnIncreasing },
  settings: { label: 'Settings', Icon: SlidersHorizontal },
};

/**
 * Bottom navigation in the game's own language: Bebas labels on the page background and a hairline
 * divider on top. The active tab shows as an orange, slightly raised icon. No pills, no cards, no glow.
 */
export function GameTabBar({ state, emitter, navigateToTab, insets }: BottomTabBarProps) {
  const { colors } = useAppTheme();
  const haptics = useSettings((s) => s.haptics);

  return (
    <View
      role="tablist"
      style={[
        styles.bar,
        { backgroundColor: colors.bg, borderTopColor: colors.border, paddingBottom: insets.bottom + SPACE[2] },
      ]}>
      {state.routes.map((route, index) => {
        const tab = TABS[route.name];
        if (!tab) return null;
        const focused = index === state.index;
        const onPress = () => {
          const event = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
          if (!focused && !event.defaultPrevented) {
            if (haptics) {
              void Haptics.performAndroidHapticsAsync(Haptics.AndroidHaptics.Segment_Tick).catch(() => undefined);
            }
            navigateToTab(route.key);
          }
        };
        const onLongPress = () => emitter.emit({ type: 'tabLongPress', target: route.key });
        return (
          <TabButton
            key={route.key}
            label={tab.label}
            Icon={tab.Icon}
            focused={focused}
            onPress={onPress}
            onLongPress={onLongPress}
          />
        );
      })}
    </View>
  );
}

interface TabButtonProps {
  label: string;
  Icon: LucideIcon;
  focused: boolean;
  onPress: () => void;
  onLongPress: () => void;
}

function TabButton({ label, Icon, focused, onPress, onLongPress }: TabButtonProps) {
  const { colors } = useAppTheme();
  const reveal = useSharedValue(focused ? 1 : 0);

  useEffect(() => {
    reveal.value = withTiming(focused ? 1 : 0, { duration: DURATION.base });
  }, [focused, reveal]);

  const iconStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: -2 * reveal.value }],
  }));

  const tint = focused ? colors.accent : colors.textFaint;
  return (
    <Pressable
      role="tab"
      accessibilityRole="tab"
      accessibilityLabel={label}
      accessibilityState={{ selected: focused }}
      onPress={onPress}
      onLongPress={onLongPress}
      style={({ pressed }) => [styles.tab, pressed && styles.pressed]}>
      <Animated.View style={iconStyle}>
        <Icon size={22} color={tint} strokeWidth={focused ? 2.25 : 1.75} />
      </Animated.View>
      <AppText
        numberOfLines={1}
        adjustsFontSizeToFit
        maxFontSizeMultiplier={1.2}
        style={[styles.label, { color: focused ? colors.text : colors.textFaint }]}>
        {label.toUpperCase()}
      </AppText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: SPACE[3] + 2,
    paddingHorizontal: SPACE[2],
  },
  tab: { flex: 1, alignItems: 'center', gap: 3, paddingHorizontal: SPACE[1], paddingBottom: 2 },
  pressed: { opacity: 0.6 },
  label: { fontFamily: FONT.display, fontSize: 15.5, lineHeight: 18, letterSpacing: 1.6, paddingTop: 2 },
});

import { WifiOff } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeInUp, FadeOutUp } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/components/app-text';
import { useIsOffline } from '@/services/network';
import { RADIUS, SPACE, useAppTheme } from '@/theme';

/** App-wide notice while the device is offline (playing and scores need the server). */
export function OfflineBanner() {
  const offline = useIsOffline();
  const { colors } = useAppTheme();
  const insets = useSafeAreaInsets();
  if (!offline) return null;

  return (
    <View pointerEvents="none" style={[styles.host, { top: insets.top + SPACE[1] }]}>
      <Animated.View
        entering={FadeInUp}
        exiting={FadeOutUp}
        accessibilityRole="alert"
        accessibilityLiveRegion="assertive"
        style={[styles.pill, { backgroundColor: colors.danger }]}>
        <WifiOff size={16} color="#ffffff" />
        <AppText variant="label" style={styles.text}>
          You&apos;re offline. Games and scores need a connection.
        </AppText>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  host: { position: 'absolute', left: SPACE[4], right: SPACE[4], alignItems: 'center' },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACE[2],
    paddingVertical: SPACE[2],
    paddingHorizontal: SPACE[4],
    borderRadius: RADIUS.pill,
    elevation: 6,
  },
  text: { color: '#ffffff', fontWeight: '600', flexShrink: 1 },
});

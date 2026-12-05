import { Trophy } from 'lucide-react-native';
import { useEffect, useEffectEvent, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, SlideInRight, SlideOutRight } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/components/app-text';
import { RADIUS, SPACE, useAppTheme } from '@/theme';

export interface Toast {
  id: number;
  title: string;
  message: string;
}

const SHOW_MS = 2800;

/** Shows queued toasts one at a time at the top of the game screen (achievement unlocks). */
export function AchievementToasts({ queue, onDone }: { queue: Toast[]; onDone: (id: number) => void }) {
  const { colors } = useAppTheme();
  const insets = useSafeAreaInsets();
  const current = queue[0];
  const currentId = current?.id;
  /** The toast playing its exit animation (hidden, but not yet removed from the queue). */
  const [leavingId, setLeavingId] = useState<number | null>(null);
  // The parent re-renders every clock tick; keep its callback out of the timer's dependencies.
  const done = useEffectEvent((id: number) => onDone(id));

  useEffect(() => {
    if (currentId === undefined) return;
    let exit: ReturnType<typeof setTimeout> | undefined;
    const hide = setTimeout(() => {
      setLeavingId(currentId);
      // Leave time for the exit animation before showing the next one.
      exit = setTimeout(() => done(currentId), 250);
    }, SHOW_MS);
    return () => {
      clearTimeout(hide);
      clearTimeout(exit);
    };
  }, [currentId]);

  if (!current || leavingId === current.id) return null;
  return (
    <View pointerEvents="none" style={[styles.host, { top: insets.top + SPACE[1] }]}>
      <Animated.View
        key={current.id}
        entering={SlideInRight.duration(280).easing(Easing.out(Easing.cubic))}
        exiting={SlideOutRight.duration(220).easing(Easing.in(Easing.cubic))}
        accessibilityLiveRegion="assertive"
        style={[styles.toast, { backgroundColor: colors.surfaceRaised, borderLeftColor: colors.accent }]}>
        <Trophy size={16} color={colors.accent} />
        <View style={styles.text}>
          <AppText variant="caption" color="accent" style={styles.title}>
            {current.title.toUpperCase()}
          </AppText>
          <AppText variant="label" style={styles.message}>
            {current.message}
          </AppText>
        </View>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  host: { position: 'absolute', right: 0, left: SPACE[4], alignItems: 'flex-end', overflow: 'hidden' },
  toast: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACE[2],
    borderLeftWidth: 3,
    borderTopLeftRadius: RADIUS.sm,
    borderBottomLeftRadius: RADIUS.sm,
    paddingVertical: SPACE[2],
    paddingLeft: SPACE[3],
    paddingRight: SPACE[4],
    maxWidth: 280,
    elevation: 4,
  },
  text: { flexShrink: 1 },
  message: { fontSize: 13, lineHeight: 18 },
  title: { fontWeight: '700', letterSpacing: 1, fontSize: 10, lineHeight: 14 },
});

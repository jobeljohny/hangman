import { AppText } from '@/components/app-text';
import { Screen } from '@/components/screen';

/** Placeholder: P2 adds sign-in, P4 the stats tiles, titles and achievements. */
export default function StatsScreen() {
  return (
    <Screen scroll>
      <AppText variant="title">Stats</AppText>
      <AppText color="textMuted">Sign in from Settings to save your runs and see your stats. Coming soon.</AppText>
    </Screen>
  );
}

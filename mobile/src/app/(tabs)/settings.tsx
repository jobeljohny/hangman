import * as Application from 'expo-application';
import { router } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { CircleHelp, FileText, Settings, Info, MessageSquare, Palette, Server, Shield, Vibrate, Volume2 } from 'lucide-react-native';
import { StyleSheet, Switch, View } from 'react-native';
import { SITE_INFO } from '@hangman/shared';

import { AccountSection } from '@/components/account-section';
import { ReminderSection } from '@/components/reminder-section';
import { AppText } from '@/components/app-text';
import { Screen } from '@/components/screen';
import { SegmentedControl } from '@/components/segmented-control';
import { SettingsRow, SettingsSection } from '@/components/settings-row';
import { ENV, IS_DEV_VARIANT } from '@/config/env';
import { useSettings, type ThemePreference } from '@/stores/settings';
import { SPACE, useAppTheme } from '@/theme';

const THEME_OPTIONS = [
  { value: 'dark', label: 'Dark' },
  { value: 'light', label: 'Light' },
  { value: 'system', label: 'System' },
] as const satisfies readonly { value: ThemePreference; label: string }[];

/** Account, appearance, gameplay, reminder and about. */
export default function SettingsScreen() {
  const { colors } = useAppTheme();
  const theme = useSettings((s) => s.theme);
  const setTheme = useSettings((s) => s.setTheme);
  const { sound, haptics, setSound, setHaptics } = useSettings();
  const switchColors = { trackColor: { false: colors.borderStrong, true: colors.accent } };
  const thumb = (on: boolean) => (on ? '#ffffff' : colors.textMuted);

  // Legal pages and feedback stay on the web (single copy), shown in a Custom Tab.
  const open = (url: string) =>
    void WebBrowser.openBrowserAsync(url, { toolbarColor: colors.surface, controlsColor: colors.accent });

  return (
    <Screen scroll contentStyle={styles.content}>
      <View style={styles.titleRow}>
        <Settings size={30} color={colors.accent} />
        <AppText variant="title" accessibilityRole="header" style={styles.title}>
          Settings
        </AppText>
      </View>

      <AccountSection />

      <SettingsSection title="Appearance">
        <View style={styles.themeRow}>
          <SettingsRow icon={Palette} label="Theme" />
          <View style={styles.themeControl}>
            <SegmentedControl accessibilityLabel="Theme" options={THEME_OPTIONS} value={theme} onChange={setTheme} />
          </View>
        </View>
      </SettingsSection>

      <SettingsSection title="Gameplay">
        <SettingsRow icon={Volume2} label="Sound effects">
          <Switch accessibilityLabel="Sound effects" value={sound} onValueChange={setSound} thumbColor={thumb(sound)} {...switchColors} />
        </SettingsRow>
        <SettingsRow icon={Vibrate} label="Vibration">
          <Switch accessibilityLabel="Vibration" value={haptics} onValueChange={setHaptics} thumbColor={thumb(haptics)} {...switchColors} />
        </SettingsRow>
      </SettingsSection>

      <ReminderSection />

      <SettingsSection title="About">
        <SettingsRow icon={CircleHelp} label="How to play" onPress={() => router.push('/instructions')} />
        <SettingsRow icon={Shield} label="Privacy Policy" onPress={() => open(SITE_INFO.url + SITE_INFO.paths.privacy)} />
        <SettingsRow icon={FileText} label="Terms of Service" onPress={() => open(SITE_INFO.url + SITE_INFO.paths.terms)} />
        <SettingsRow icon={MessageSquare} label="Send feedback" onPress={() => open(SITE_INFO.feedbackUrl)} />
        <SettingsRow
          icon={Info}
          label="Version"
          value={`${Application.nativeApplicationVersion ?? '?'} (${Application.nativeBuildVersion ?? '?'})`}
        />
        {IS_DEV_VARIANT && <SettingsRow icon={Server} label="API" value={ENV.apiUrl.replace(/^https?:\/\//, '')} />}
      </SettingsSection>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { gap: SPACE[5] },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: SPACE[3] },
  title: { fontSize: 32, lineHeight: 36 },
  themeRow: { paddingBottom: SPACE[3] },
  themeControl: { paddingHorizontal: SPACE[1] },
});

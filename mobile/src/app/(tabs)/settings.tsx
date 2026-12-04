import * as Application from 'expo-application';
import * as WebBrowser from 'expo-web-browser';
import { FileText, Info, MessageSquare, Palette, Server, Shield, Vibrate, Volume2 } from 'lucide-react-native';
import { StyleSheet, Switch, View } from 'react-native';
import { SITE_INFO } from '@hangman/shared';

import { AccountSection } from '@/components/account-section';
import { AppText } from '@/components/app-text';
import { Screen } from '@/components/screen';
import { SegmentedControl } from '@/components/segmented-control';
import { SettingsRow, SettingsSection } from '@/components/settings-row';
import { ENV, IS_DEV_VARIANT } from '@/config/env';
import { useSettings, type ThemePreference } from '@/stores/settings';
import { SPACE, useAppTheme } from '@/theme';

const THEME_OPTIONS = [
  { value: 'system', label: 'System' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
] as const satisfies readonly { value: ThemePreference; label: string }[];

/** P5 adds notifications and "How to play". */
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
      <AppText variant="title">Settings</AppText>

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

      <SettingsSection title="About">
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
  themeRow: { paddingBottom: SPACE[3] },
  themeControl: { paddingHorizontal: SPACE[4] },
});

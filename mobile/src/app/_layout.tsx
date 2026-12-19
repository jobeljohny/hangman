import { applyTheme, useSettings } from '@/stores/settings'; // hydrates synchronously and applies the saved theme

import { QueryClientProvider } from '@tanstack/react-query';
import { Stack, ThemeProvider } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as SystemUI from 'expo-system-ui';
import { useEffect } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { DialogHost } from '@/components/dialog';
import { OfflineBanner } from '@/components/offline-banner';
import { useAppUpdate } from '@/hooks/use-app-update';
import '@/services/network'; // connects React Query's online state to NetInfo
import { queryClient } from '@/services/query-client';
import { useAuth } from '@/stores/auth';
import { FONT, navigationTheme, useAppTheme, type AppTheme } from '@/theme';

/** Native header for pushed pages (back arrow, predictive back), styled like the app's titles. */
const pageHeader = ({ colors }: AppTheme, title: string) => ({
  headerShown: true,
  title,
  headerStyle: { backgroundColor: colors.bg },
  headerTintColor: colors.text,
  headerTitleStyle: { fontFamily: FONT.display, fontSize: 28 },
  headerShadowVisible: false,
});

/** A screen opened straight from a link (a duel invite) still has the tabs underneath to go back to. */
export const unstable_settings = { anchor: '(tabs)' };

// Restore the Firebase session as early as possible.
useAuth.getState().init();

export default function RootLayout() {
  const theme = useAppTheme();
  const needsUsername = useAuth((s) => s.status === 'needsUsername');
  useAppUpdate();

  useEffect(() => {
    // The override is per activity on Android: re-apply it when a new activity mounts the app
    // (e.g. relaunch after backing out), so native dialogs follow the chosen theme too.
    applyTheme(useSettings.getState().theme);
  }, []);

  useEffect(() => {
    // Root view colour: shows behind screen transitions and the keyboard instead of white.
    void SystemUI.setBackgroundColorAsync(theme.colors.bg);
  }, [theme.colors.bg]);

  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: theme.colors.bg }}>
      <QueryClientProvider client={queryClient}>
        <ThemeProvider value={navigationTheme(theme)}>
          <StatusBar style={theme.scheme === 'dark' ? 'light' : 'dark'} />
          <Stack screenOptions={{ headerShown: false }}>
            {/* A signed-in user without a username must pick one first (same rule as the web). */}
            <Stack.Protected guard={!needsUsername} redirectTo="/username">
              <Stack.Screen name="(tabs)" />
              {/* The game covers the tabs: no distractions mid-round. */}
              <Stack.Screen name="game" options={{ presentation: 'fullScreenModal', animation: 'slide_from_bottom' }} />
              <Stack.Screen name="titles" options={pageHeader(theme, 'Titles')} />
              <Stack.Screen name="instructions" options={pageHeader(theme, 'How to play')} />
              <Stack.Screen name="duel/index" options={pageHeader(theme, 'Duel')} />
              {/* Opened by the entry screen or an invite link (hangmanonline.in/duel/CODE). No header: the room
                  screen handles leaving itself (it asks first mid-duel). */}
              <Stack.Screen name="duel/[code]" options={{ animation: 'slide_from_bottom' }} />
            </Stack.Protected>
            <Stack.Protected guard={needsUsername} redirectTo="/">
              <Stack.Screen name="username" options={{ animation: 'slide_from_bottom', gestureEnabled: false }} />
            </Stack.Protected>
          </Stack>
          <OfflineBanner />
          <DialogHost />
        </ThemeProvider>
      </QueryClientProvider>
    </GestureHandlerRootView>
  );
}

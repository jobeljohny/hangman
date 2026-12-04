import '@/stores/settings'; // hydrates synchronously and applies the saved theme before first render

import { QueryClientProvider } from '@tanstack/react-query';
import { Stack, ThemeProvider } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as SystemUI from 'expo-system-ui';
import { useEffect } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { queryClient } from '@/services/query-client';
import { useAuth } from '@/stores/auth';
import { FONT, navigationTheme, useAppTheme } from '@/theme';

// Restore the Firebase session as early as possible.
useAuth.getState().init();

export default function RootLayout() {
  const theme = useAppTheme();
  const needsUsername = useAuth((s) => s.status === 'needsUsername');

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
              <Stack.Screen
                name="titles"
                options={{
                  headerShown: true,
                  title: 'Titles',
                  headerStyle: { backgroundColor: theme.colors.bg },
                  headerTintColor: theme.colors.text,
                  headerTitleStyle: { fontFamily: FONT.display, fontSize: 28 },
                  headerShadowVisible: false,
                }}
              />
            </Stack.Protected>
            <Stack.Protected guard={needsUsername} redirectTo="/">
              <Stack.Screen name="username" options={{ animation: 'slide_from_bottom', gestureEnabled: false }} />
            </Stack.Protected>
          </Stack>
        </ThemeProvider>
      </QueryClientProvider>
    </GestureHandlerRootView>
  );
}

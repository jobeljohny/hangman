import '@/stores/settings'; // hydrates synchronously and applies the saved theme before first render

import { QueryClient, QueryClientProvider, focusManager } from '@tanstack/react-query';
import { Stack, ThemeProvider } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as SystemUI from 'expo-system-ui';
import { useEffect } from 'react';
import { AppState } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { navigationTheme, useAppTheme } from '@/theme';

const queryClient = new QueryClient({
  defaultOptions: { queries: { staleTime: 30_000, retry: 2 } },
});

// React Query's "refetch on focus" listens to the browser; on native, app foregrounding is the focus.
AppState.addEventListener('change', (status) => focusManager.setFocused(status === 'active'));

export default function RootLayout() {
  const theme = useAppTheme();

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
            <Stack.Screen name="(tabs)" />
            {/* The game covers the tabs: no distractions mid-round. */}
            <Stack.Screen name="game" options={{ presentation: 'fullScreenModal', animation: 'slide_from_bottom' }} />
          </Stack>
        </ThemeProvider>
      </QueryClientProvider>
    </GestureHandlerRootView>
  );
}

import { QueryClient, focusManager } from '@tanstack/react-query';
import { AppState } from 'react-native';

export const queryClient = new QueryClient({
  defaultOptions: { queries: { staleTime: 30_000, retry: 2 } },
});

/** Query keys. Everything under `me` belongs to the signed-in user and is dropped on sign-out. */
export const queryKeys = {
  leaderboard: ['leaderboard'] as const,
  me: ['me'] as const,
  myStats: ['me', 'stats'] as const,
  myAchievements: ['me', 'achievements'] as const,
};

// React Query's "refetch on focus" listens to the browser; on native, app foregrounding is the focus.
AppState.addEventListener('change', (status) => focusManager.setFocused(status === 'active'));

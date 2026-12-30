import { QueryClient, focusManager } from '@tanstack/react-query';
import { AppState } from 'react-native';
import { ApiError } from '@hangman/shared';

/**
 * Retries only what can succeed on a second try: a network failure, a server error or a 429.
 * Other 4xx answers (no profile, signed out, bad request) would just fail again, costing a request each.
 */
export function shouldRetry(failureCount: number, error: unknown): boolean {
  if (failureCount >= 2) return false;
  if (!(error instanceof ApiError)) return true; // network error, timeout
  return error.status >= 500 || error.status === 429;
}

export const queryClient = new QueryClient({
  defaultOptions: { queries: { staleTime: 30_000, retry: shouldRetry } },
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

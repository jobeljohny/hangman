import { useQuery } from '@tanstack/react-query';
import { useIsFocused } from 'expo-router';

import { api } from '@/services/api';
import { queryKeys } from '@/services/query-client';
import { useAuth } from '@/stores/auth';

/*
 * Screens only observe their queries while focused (`subscribed`). Tab screens stay mounted under the
 * game, and the game invalidates these after every round: unobserved, they are just marked stale and
 * refetch once, when their screen is shown again, instead of after every round (each fetch is a
 * Worker request, capped per day on the free plan).
 */

/** Top 50 by highscore (public). */
export function useLeaderboard() {
  const focused = useIsFocused();
  return useQuery({ queryKey: queryKeys.leaderboard, queryFn: api.getLeaderboard, subscribed: focused });
}

/** The signed-in player's statistics and global rank. Idle for guests. */
export function useMyStats() {
  const signedIn = useAuth((s) => s.status === 'signedIn');
  const focused = useIsFocused();
  return useQuery({ queryKey: queryKeys.myStats, queryFn: api.getMyStats, enabled: signedIn, subscribed: focused });
}

/** Unlocked achievement ids with their unlock time. Idle for guests. */
export function useMyAchievements() {
  const signedIn = useAuth((s) => s.status === 'signedIn');
  const focused = useIsFocused();
  return useQuery({
    queryKey: queryKeys.myAchievements,
    queryFn: api.getMyAchievements,
    enabled: signedIn,
    subscribed: focused,
  });
}

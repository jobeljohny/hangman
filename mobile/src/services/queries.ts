import { useQuery } from '@tanstack/react-query';

import { api } from '@/services/api';
import { queryKeys } from '@/services/query-client';
import { useAuth } from '@/stores/auth';

/** Top 50 by highscore (public). */
export const useLeaderboard = () => useQuery({ queryKey: queryKeys.leaderboard, queryFn: api.getLeaderboard });

/** The signed-in player's statistics and global rank. Idle for guests. */
export function useMyStats() {
  const signedIn = useAuth((s) => s.status === 'signedIn');
  return useQuery({ queryKey: queryKeys.myStats, queryFn: api.getMyStats, enabled: signedIn });
}

/** Unlocked achievement ids with their unlock time. Idle for guests. */
export function useMyAchievements() {
  const signedIn = useAuth((s) => s.status === 'signedIn');
  return useQuery({ queryKey: queryKeys.myAchievements, queryFn: api.getMyAchievements, enabled: signedIn });
}

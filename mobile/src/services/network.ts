import NetInfo, { useNetInfo, type NetInfoState } from '@react-native-community/netinfo';
import { onlineManager } from '@tanstack/react-query';

/** Offline only when the OS says so: `isInternetReachable` is null while unknown, which counts as online. */
const isOffline = (s: Pick<NetInfoState, 'isConnected' | 'isInternetReachable'>) =>
  s.isConnected === false || s.isInternetReachable === false;

// React Query pauses requests while offline and refetches when the connection returns, instead of
// burning retries on a dead network.
onlineManager.setEventListener((setOnline) => NetInfo.addEventListener((state) => setOnline(!isOffline(state))));

export function useIsOffline(): boolean {
  return isOffline(useNetInfo());
}

/** Current connectivity, for one-off decisions (e.g. which error message to show). */
export const isOnlineNow = () => onlineManager.isOnline();

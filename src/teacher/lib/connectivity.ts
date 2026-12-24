import { Platform } from 'react-native';
import { create } from 'zustand';

/**
 * Offline detection without `@react-native-community/netinfo` (not a dependency of this app yet).
 * - Native: the query cache reports network failures and later successes (see lib/query-client.ts).
 * - Web: the browser's online/offline events as well.
 * When netinfo is installed, replace the feeder with `NetInfo.addEventListener` and keep this store as is.
 */
type ConnectivityState = {
  offline: boolean;
  setOffline: (offline: boolean) => void;
};

export const useConnectivityStore = create<ConnectivityState>((set) => ({
  offline: false,
  setOffline: (offline) => set((s) => (s.offline === offline ? s : { offline })),
}));

/** True for errors that mean "the request never reached the server" (ApiError#isNetworkError). */
export const isConnectivityFailure = (error: unknown): boolean =>
  typeof error === 'object' && error !== null && 'isNetworkError' in error && (error as { isNetworkError: unknown }).isNetworkError === true;

if (Platform.OS === 'web' && typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
  const sync = () => useConnectivityStore.getState().setOffline(typeof navigator !== 'undefined' && navigator.onLine === false);
  window.addEventListener('online', sync);
  window.addEventListener('offline', sync);
}

import NetInfo from '@react-native-community/netinfo';
import { onlineManager } from '@tanstack/react-query';
import { Platform } from 'react-native';
import { create } from 'zustand';

/**
 * Real-time offline detection backed by `@react-native-community/netinfo` (native)
 * and `navigator.onLine` (web), synced with TanStack Query's `onlineManager` so
 * paused queries automatically resume when connectivity returns.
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
  const sync = () => {
    const isOffline = typeof navigator !== 'undefined' && navigator.onLine === false;
    useConnectivityStore.getState().setOffline(isOffline);
    onlineManager.setOnline(!isOffline);
  };
  window.addEventListener('online', sync);
  window.addEventListener('offline', sync);
} else if (Platform.OS !== 'web' && typeof NetInfo?.addEventListener === 'function') {
  NetInfo.addEventListener((state) => {
    const isOffline = state.isConnected === false || state.isInternetReachable === false;
    useConnectivityStore.getState().setOffline(isOffline);
    onlineManager.setOnline(!isOffline);
  });
}

import { QueryCache, QueryClient } from '@tanstack/react-query';

import { ApiError } from '@teacher/api/client';
import { isConnectivityFailure, useConnectivityStore } from '@teacher/lib/connectivity';

/**
 * TanStack Query configuration.
 * - Server errors and 4xx (except 429) are not retried automatically; the
 *   screens surface them with explicit retry actions instead.
 * - Transient failures (network, timeout, 429, 5xx) retry up to twice.
 * - A network failure marks the app offline (OfflineBanner); the next successful query clears it.
 */
export const queryClient = new QueryClient({
  queryCache: new QueryCache({
    onError: (error) => {
      if (isConnectivityFailure(error)) useConnectivityStore.getState().setOffline(true);
    },
    onSuccess: () => useConnectivityStore.getState().setOffline(false),
  }),
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      gcTime: 5 * 60_000,
      refetchOnWindowFocus: false,
      retry: (failureCount, error) => {
        if (error instanceof ApiError) {
          return error.canRetry && failureCount < 2;
        }
        return failureCount < 2;
      },
    },
    mutations: {
      retry: false,
    },
  },
});

import { QueryClient } from '@tanstack/react-query';

/** Staff app query cache. Kept separate from teacher/parent caches so one role never renders another's data. */
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      gcTime: 5 * 60_000,
      refetchOnWindowFocus: false,
      retry: (failureCount) => failureCount < 1,
    },
    mutations: { retry: false },
  },
});

import { useQuery } from '@tanstack/react-query';

import { timetableApi } from '@teacher/api/services';

export function useTimetable() {
  return useQuery({
    queryKey: ['timetable'],
    queryFn: async () => (await timetableApi.list()) ?? [],
  });
}

export function usePeriods() {
  return useQuery({
    queryKey: ['timetable', 'periods'],
    queryFn: async () => (await timetableApi.periods()) ?? [],
  });
}

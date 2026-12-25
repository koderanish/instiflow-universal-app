import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { classLogsApi } from '@teacher/api/services';
import { queryKeys } from '@teacher/constants/query-keys';
import type { NewClassLogEntry } from '@teacher/types/models';

export function useClassLogs(from?: string, to?: string, limit = 500, enabled = true) {
  return useQuery({
    queryKey: [...queryKeys.classLogs.all, { from: from ?? null, to: to ?? null, limit }],
    queryFn: () => classLogsApi.list({ from, to, limit }),
    enabled,
  });
}

export interface SaveDailyLogInput {
  entry: NewClassLogEntry;
}

/** Creates one daily log linked to its timetable slot (backend 409s duplicates). */
export function useSaveDailyLog() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ entry }: SaveDailyLogInput) => classLogsApi.create(entry),
    onSettled: () => queryClient.invalidateQueries({ queryKey: queryKeys.classLogs.all }),
  });
}

export interface UpdateDailyLogInput {
  id: string;
  patch: { topic?: string; homework?: string; notes?: string };
}

/** Updates topic/homework/notes of the teacher's own log. */
export function useUpdateDailyLog() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, patch }: UpdateDailyLogInput) => classLogsApi.update(id, patch),
    onSettled: () => queryClient.invalidateQueries({ queryKey: queryKeys.classLogs.all }),
  });
}

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { resultsApi } from '@teacher/api/services';
import { queryKeys } from '@teacher/constants/query-keys';
import type { MarkPayload } from './entry';

export function useMarksSheet(examId: number | null, classId: number | null, sectionId?: number | null) {
  return useQuery({
    queryKey: queryKeys.marks.sheet(examId ?? 0, classId ?? 0, sectionId ?? 0),
    queryFn: () => resultsApi.marksSheet({ examId: examId as number, classId: classId as number, sectionId: sectionId ?? undefined }),
    enabled: examId !== null && classId !== null,
  });
}

export function useSaveMarks(examId: number, classId: number) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (marks: MarkPayload[]) => resultsApi.saveMarks({ examId, classId, marks }),
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: queryKeys.marks.sheet(examId, classId) });
      await client.invalidateQueries({ queryKey: ['results'] });
    },
  });
}

/** Class-teacher flow: recalculate totals, then publish the result to parents at once (optionally one section). */
export function usePublishResults(examId: number, classId: number, sectionId?: number | null) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      await resultsApi.recalculate({ examId, classId, sectionId: sectionId ?? undefined });
      return resultsApi.publish({ examId, classId, sectionId: sectionId ?? undefined });
    },
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: ['results'] });
      await client.invalidateQueries({ queryKey: queryKeys.marks.sheet(examId, classId, sectionId ?? 0) });
    },
  });
}

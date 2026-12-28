import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { resultsApi } from '@teacher/api/services';
import { queryKeys } from '@teacher/constants/query-keys';
import type { MarkPayload } from './entry';

export function useMarksSheet(examId: number | null, classId: number | null, sectionId?: number | null) {
  return useQuery({
    queryKey: queryKeys.marks.sheet(examId ?? 0, classId ?? 0, sectionId ?? 0),
    queryFn: () => resultsApi.marksSheet({ examId: examId as number, classId: classId as number, sectionId: sectionId ?? undefined }),
    enabled: examId !== null && classId !== null,
    // Reopening a sheet right after saving must show saved values/counts,
    // never the 30s-stale cache. Cached data still paints instantly while
    // the refetch runs.
    staleTime: 0,
    refetchOnMount: 'always',
  });
}

export function useSaveMarks(examId: number, classId: number) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (marks: MarkPayload[]) => resultsApi.saveMarks({ examId, classId, marks }),
    onSuccess: async () => {
      // Prefix key: covers the section sheet just saved and the Marks
      // cards counts for every section of this exam+class.
      await client.invalidateQueries({ queryKey: queryKeys.marks.forExamClass(examId, classId) });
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
      await client.invalidateQueries({ queryKey: queryKeys.marks.forExamClass(examId, classId) });
    },
  });
}

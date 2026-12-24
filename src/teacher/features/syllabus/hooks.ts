import { useQuery } from '@tanstack/react-query';

import { syllabusApi } from '@teacher/api/services';
import { queryKeys } from '@teacher/constants/query-keys';

/** All syllabus units for the teacher's institution, with chapters nested. */
export function useSyllabus(filters?: { subject?: string; className?: string }) {
  return useQuery({
    queryKey: filters
      ? queryKeys.syllabus.filtered(filters)
      : queryKeys.syllabus.all,
    queryFn: async () => (await syllabusApi.list(filters)) ?? [],
  });
}
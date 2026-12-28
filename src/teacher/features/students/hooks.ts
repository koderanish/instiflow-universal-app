import { useQuery } from '@tanstack/react-query';

import { studentsApi } from '@teacher/api/services';
import type { StudentRecord } from '@teacher/api/services/students.service';
import { queryKeys } from '@teacher/constants/query-keys';
import { usePagedQuery } from '@teacher/lib/use-paged-query';

export function useStudents(
  params?: { classId?: number; sectionId?: number; search?: string; limit?: number },
  enabled = true,
) {
  return useQuery({
    queryKey: [...queryKeys.classes.all, 'students', params ?? {}],
    queryFn: async () => (await studentsApi.list(params)) ?? [],
    enabled,
  });
}

const studentKey = (student: StudentRecord): number => student.id;

/** Students, 50 at a time. `search` is sent to the server; the screen also filters the loaded pages. */
export function useInfiniteStudents(
  params?: { classId?: number; sectionId?: number; search?: string },
  enabled = true,
) {
  return usePagedQuery({
    queryKey: [...queryKeys.classes.all, 'students', 'paged', params ?? {}],
    fetchPage: (page) => studentsApi.list({ ...params, ...page }),
    getKey: studentKey,
    enabled,
    // Section change must show loading, never the previous section's names.
    keepPrevious: false,
  });
}

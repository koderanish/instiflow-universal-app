import { useQuery } from '@tanstack/react-query';

import { attendanceApi } from '@teacher/api/services';
import { queryKeys } from '@teacher/constants/query-keys';

/** What the server already has for one class (or one section of it) on one day (`YYYY-MM-DD`). Empty when nothing was saved. */
export function useAttendanceDay(classId: number, date: string, sectionId: number | null = null) {
  return useQuery({
    queryKey: queryKeys.attendance.day(classId, date, sectionId),
    queryFn: () => attendanceApi.list({ classId, date, sectionId: sectionId ?? undefined }),
    // Always re-read when the screen opens, so a second device's save is never overwritten blindly.
    staleTime: 0,
    gcTime: 60_000,
  });
}

/** Class ids with any saved attendance rows on one day — drives "taken" states on the Today screen. */
export function useAttendanceTaken(date: string) {
  return useQuery({
    queryKey: queryKeys.attendance.taken(date),
    // class_id arrives as a string (bigint over the wire) — coerce, don't drop.
    queryFn: async () => {
      const rows = await attendanceApi.list({ date });
      const ids = new Set<number>();
      for (const r of rows ?? []) {
        const id = Number((r as { class_id?: unknown }).class_id);
        if (Number.isInteger(id)) ids.add(id);
      }
      return ids;
    },
    staleTime: 30_000,
  });
}

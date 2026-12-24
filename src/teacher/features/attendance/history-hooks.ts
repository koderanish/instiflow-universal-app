import { useQuery } from '@tanstack/react-query';

import { attendanceHistoryApi } from '@teacher/api/services';
import { queryKeys } from '@teacher/constants/query-keys';
import { monthRange, summarizeByDay, type MonthRef } from './history';

/** Days of one month for one class, with present / absent / late counts. */
export function useAttendanceHistory(classId: number | null, month: MonthRef, sectionId: number | null = null) {
  const { from, to } = monthRange(month);
  return useQuery({
    queryKey: queryKeys.attendanceHistory.month(classId ?? 0, from, to, sectionId),
    queryFn: () => attendanceHistoryApi.list({ classId: classId ?? 0, sectionId: sectionId ?? undefined, from, to }),
    enabled: classId !== null,
    select: summarizeByDay,
  });
}

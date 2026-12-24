import type { AttendanceDay } from '@staff/types/staff';

export type MonthSummary = { present: number; late: number; absent: number };

/** Counts for the month chips. On leave is not counted as absent. */
export const summarize = (days: AttendanceDay[]): MonthSummary =>
  days.reduce<MonthSummary>(
    (acc, d) => {
      if (d.status === 'present') acc.present += 1;
      else if (d.status === 'late') acc.late += 1;
      else if (d.status === 'absent') acc.absent += 1;
      return acc;
    },
    { present: 0, late: 0, absent: 0 },
  );

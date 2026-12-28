/**
 * Today quick-action rules.
 *
 * Marks from Today is a general entry: it must show every assigned
 * class/subject, so it never carries the up-next class filter. Only a
 * class hub may open Marks filtered to that class/section.
 */
export function generalMarksRoute() {
  return '/teacher/(app)/marks' as const;
}

/**
 * How long Today may hide behind its skeleton while timetable/periods
 * load. The API timeout is much longer and transient failures retry,
 * so without this cap a hung fetch can blank the screen for a minute.
 */
export const TODAY_SCHEDULE_TIMEOUT_MS = 8_000;

export function shouldShowScheduleTimeout(loading: boolean, waitedMs: number): boolean {
  return loading && waitedMs >= TODAY_SCHEDULE_TIMEOUT_MS;
}

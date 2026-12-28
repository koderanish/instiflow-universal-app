import type { Assignment, SubmissionRow, SubmissionStatus } from '@teacher/types/models';

/** Done on the teacher's screen: submitted, late, or graded. Never shown as jargon. */
export function isDone(status: SubmissionStatus): boolean {
  return status === 'submitted' || status === 'late' || status === 'graded';
}

/** Split rows into done vs not-complete (pending). */
export function partition(rows: readonly SubmissionRow[]): { done: SubmissionRow[]; pending: SubmissionRow[] } {
  const done: SubmissionRow[] = [];
  const pending: SubmissionRow[] = [];
  for (const row of rows) {
    if (isDone(row.status)) done.push(row);
    else pending.push(row);
  }
  return { done, pending };
}

/** Whole-number completion percentage, safe for an empty class. */
export function completionPercent(done: number, total: number): number {
  if (!Number.isFinite(done) || !Number.isFinite(total) || total <= 0) return 0;
  return Math.min(100, Math.max(0, Math.round((Math.max(0, done) / total) * 100)));
}

/** "12 Oct" for an ISO submitted_at; null when missing or unreadable. */
export function formatSubmittedDay(value: string | null | undefined, locale: string): string | null {
  if (!value) return null;
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toLocaleDateString(locale === 'hi' ? 'hi-IN' : 'en-IN', { day: 'numeric', month: 'short' });
}

/**
 * Previous homework of one class, newest first, capped for inline display.
 * Includes every status (active, closed, draft) — it is history, and tapping
 * a row opens the details screen where marking happens.
 */
export function recentForClass(
  assignments: readonly Assignment[],
  classId: number | string | null,
  excludeId?: number | string,
  limit = 5,
  subjectId?: number | string | null
): Assignment[] {
  if (classId === null || classId === undefined) return [];
  const want = String(classId);
  return assignments
    .filter((a) => String(a.class_id) === want && (subjectId == null || String(a.subject_id ?? '') === String(subjectId)) && (excludeId === undefined || String(a.id) !== String(excludeId)))
    .sort((a, b) => b.created_at.localeCompare(a.created_at) || Number(b.id) - Number(a.id))
    .slice(0, Math.max(0, limit));
}

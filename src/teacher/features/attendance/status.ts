/**
 * Pure logic for the attendance screen. No React, so it is unit tested.
 * Everyone starts Present; a tap on a row steps Present -> Absent -> Late -> Present.
 */
import type { AttendanceRecord, AttendanceStatus } from '@teacher/api/services/attendance.service';
import { clockIST } from '@teacher/utils/date-ist';

export type StatusMap = Record<number, AttendanceStatus>;
export type StatusCounts = Record<AttendanceStatus, number>;

export const STATUS_ORDER: readonly AttendanceStatus[] = ['present', 'absent', 'late'];

/** The status a row moves to when tapped. */
export const nextAttendanceStatus = (status: AttendanceStatus): AttendanceStatus => {
  if (status === 'present') return 'absent';
  if (status === 'absent') return 'late';
  return 'present';
};

/** Position in `STATUS_ORDER`, used to drive colour cross-fades. */
export const statusIndex = (status: AttendanceStatus): number => STATUS_ORDER.indexOf(status);

/** Counts for the roster. A student with no entry is Present. */
export const countStatuses = (studentIds: readonly number[], statuses: StatusMap): StatusCounts => {
  const counts: StatusCounts = { present: 0, absent: 0, late: 0 };
  for (const id of studentIds) counts[statuses[id] ?? 'present'] += 1;
  return counts;
};

/** True when the two maps give every student the same status (missing means Present). */
export const sameStatuses = (studentIds: readonly number[], a: StatusMap, b: StatusMap): boolean =>
  studentIds.every((id) => (a[id] ?? 'present') === (b[id] ?? 'present'));

/** Only the non-default entries, so a saved copy stays small. */
export const compactStatuses = (studentIds: readonly number[], statuses: StatusMap): StatusMap => {
  const out: StatusMap = {};
  for (const id of studentIds) {
    const status = statuses[id] ?? 'present';
    if (status !== 'present') out[id] = status;
  }
  return out;
};

const pad = (n: number): string => String(n).padStart(2, '0');

/** Local `YYYY-MM-DD`. */
export const toISODate = (d: Date): string => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

/** Local noon of an ISO date, so adding days never slips across a DST change. */
export const fromISODate = (iso: string): Date => {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y ?? 1970, (m ?? 1) - 1, d ?? 1, 12);
};

export const shiftISODate = (iso: string, days: number): string => {
  const d = fromISODate(iso);
  d.setDate(d.getDate() + days);
  return toISODate(d);
};

/** Attendance cannot be taken for a day that has not happened. */
export const isFutureISODate = (iso: string, todayISO: string): boolean => iso > todayISO;

/** `HH:MM` on a 24 hour clock. */
export const formatClock = (d: Date): string => `${pad(d.getHours())}:${pad(d.getMinutes())}`;

const isAttendanceStatus = (value: string): value is AttendanceStatus => STATUS_ORDER.some((status) => status === value);

/**
 * Statuses saved on the server, keyed by student. Statuses the roll call cannot show (such as
 * 'leave') are left out, so those students read as Present and are never rewritten unless touched.
 */
export const statusesFromRecords = (records: readonly AttendanceRecord[]): StatusMap => {
  const out: StatusMap = {};
  for (const record of records) {
    if (isAttendanceStatus(record.status)) out[record.student_id] = record.status;
  }
  return out;
};

/**
 * Whether the server has this day, and when it was last saved (`HH:MM` IST) if it says so.
 * Null when nothing is saved yet.
 */
export const savedInfo = (records: readonly AttendanceRecord[]): { time: string | null } | null => {
  if (records.length === 0) return null;
  let latest = 0;
  for (const record of records) {
    const stamp = Date.parse(record.updated_at ?? record.created_at ?? '');
    if (!Number.isNaN(stamp) && stamp > latest) latest = stamp;
  }
  return { time: latest > 0 ? clockIST(new Date(latest)) : null };
};

export type AttendanceRowToSave = { student_id: number; status: AttendanceStatus };

/**
 * What Save must send. Nothing saved yet: the whole roster. Editing a saved day: only students
 * whose status changed, plus students with no saved row (for example newly enrolled).
 */
export const rowsToSave = (studentIds: readonly number[], statuses: StatusMap, records: readonly AttendanceRecord[]): AttendanceRowToSave[] => {
  const saved = new Map(records.map((record) => [record.student_id, record.status]));
  const everyone = records.length === 0;
  const rows: AttendanceRowToSave[] = [];
  for (const id of studentIds) {
    const current = statuses[id] ?? 'present';
    const before = saved.get(id);
    const unchanged = before === undefined ? false : isAttendanceStatus(before) ? before === current : statuses[id] === undefined;
    if (everyone || !unchanged) rows.push({ student_id: id, status: current });
  }
  return rows;
};

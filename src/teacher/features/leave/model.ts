import { z } from 'zod';

export type LeaveStatus = 'pending' | 'approved' | 'rejected';

export interface LeaveRequest {
  id: number;
  studentId: number | null;
  studentName: string;
  className: string | null;
  fromDate: string;
  toDate: string;
  reason: string | null;
  status: LeaveStatus;
  remark: string | null;
}

const idLike = z.union([z.number(), z.string()]);
const text = z.string().nullable().optional();

/** Accepts both the current backend names (snake_case, review_note) and the new camelCase contract. */
const rawLeaveSchema = z.object({
  id: idLike,
  studentId: idLike.nullable().optional(),
  student_id: idLike.nullable().optional(),
  studentName: text,
  student_full_name: text,
  student_name: text,
  className: text,
  class_name: text,
  fromDate: text,
  start_date: text,
  toDate: text,
  end_date: text,
  reason: text,
  status: text,
  remark: text,
  review_note: text,
});

const toNumber = (value: string | number | null | undefined): number | null => {
  if (value === null || value === undefined || value === '') return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
};

const clean = (value: string | null | undefined): string | null => {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
};

export const toLeaveStatus = (value: string | null | undefined): LeaveStatus => {
  const v = (value ?? '').toLowerCase();
  return v === 'approved' || v === 'rejected' ? v : 'pending';
};

/** Returns null for rows that cannot be shown (no usable id). */
export const mapLeaveRequest = (raw: unknown): LeaveRequest | null => {
  const parsed = rawLeaveSchema.safeParse(raw);
  if (!parsed.success) return null;
  const r = parsed.data;
  const id = toNumber(r.id);
  if (id === null) return null;
  const from = clean(r.fromDate ?? r.start_date) ?? '';
  return {
    id,
    studentId: toNumber(r.studentId ?? r.student_id),
    studentName: clean(r.studentName ?? r.student_full_name ?? r.student_name) ?? '',
    className: clean(r.className ?? r.class_name),
    fromDate: from,
    toDate: clean(r.toDate ?? r.end_date) ?? from,
    reason: clean(r.reason),
    status: toLeaveStatus(r.status),
    remark: clean(r.remark ?? r.review_note),
  };
};

export const mapLeaveList = (raw: unknown): LeaveRequest[] => (Array.isArray(raw) ? raw.map(mapLeaveRequest).filter((x): x is LeaveRequest => x !== null) : []);

export type LeaveTab = 'pending' | 'reviewed';

export const filterByTab = (items: readonly LeaveRequest[], tab: LeaveTab): LeaveRequest[] => items.filter((item) => (tab === 'pending' ? item.status === 'pending' : item.status !== 'pending'));

export const countPending = (items: readonly LeaveRequest[] | undefined): number => (items ?? []).filter((item) => item.status === 'pending').length;

export const statusTone = (status: LeaveStatus): 'warning' | 'success' | 'danger' => (status === 'pending' ? 'warning' : status === 'approved' ? 'success' : 'danger');

/** Applies a review to one item (used for the optimistic update). */
export const applyReview = (items: readonly LeaveRequest[], id: number, status: Exclude<LeaveStatus, 'pending'>, remark: string | null): LeaveRequest[] =>
  items.map((item) => (item.id === id ? { ...item, status, remark: remark ?? item.remark } : item));

interface YmdParts {
  y: number;
  m: number;
  d: number;
}

const parseYmd = (value: string): YmdParts | null => {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
  if (!match) return null;
  return { y: Number(match[1]), m: Number(match[2]), d: Number(match[3]) };
};

/** "3 Oct", "3–5 Oct" or "30 Sep – 2 Oct" from YYYY-MM-DD (or ISO) strings. `monthLabel` gets 1..12. */
export const formatDateRange = (from: string, to: string, monthLabel: (month1to12: number) => string): string => {
  const a = parseYmd(from);
  const b = parseYmd(to);
  if (!a && !b) return '';
  if (!a || !b) {
    const only = a ?? b;
    return only ? `${only.d} ${monthLabel(only.m)}` : '';
  }
  if (a.y === b.y && a.m === b.m && a.d === b.d) return `${a.d} ${monthLabel(a.m)}`;
  if (a.y === b.y && a.m === b.m) return `${a.d}–${b.d} ${monthLabel(a.m)}`;
  return `${a.d} ${monthLabel(a.m)} – ${b.d} ${monthLabel(b.m)}`;
};

/** Inclusive number of days, at least 1. */
export const daysInRange = (from: string, to: string): number => {
  const a = parseYmd(from);
  const b = parseYmd(to);
  if (!a || !b) return 1;
  const diff = Math.round((Date.UTC(b.y, b.m - 1, b.d) - Date.UTC(a.y, a.m - 1, a.d)) / 86_400_000);
  return Math.max(1, diff + 1);
};

/** The teacher's own leave request (staff leave), as shown in My Leave. */
export interface MyLeaveRequest {
  id: number;
  leaveType: string | null;
  fromDate: string;
  toDate: string;
  reason: string | null;
  status: LeaveStatus;
  remark: string | null;
}

const rawMyLeaveSchema = z.object({
  id: idLike,
  leave_type: text,
  leaveType: text,
  type: text,
  start_date: text,
  fromDate: text,
  end_date: text,
  toDate: text,
  reason: text,
  status: text,
  remark: text,
  review_note: text,
  // Owner identifiers, in whichever shape the backend sends them. Used to
  // keep other staff members' leave out of My Leave if the list is wider
  // than this teacher.
  user_id: idLike.nullable().optional(),
  userId: idLike.nullable().optional(),
  employee_id: idLike.nullable().optional(),
  employeeId: idLike.nullable().optional(),
  applicant_id: idLike.nullable().optional(),
  requested_by: idLike.nullable().optional(),
  requested_by_id: idLike.nullable().optional(),
});

export interface MyLeaveRow {
  request: MyLeaveRequest;
  ownerIds: number[];
}

export const mapMyLeaveRow = (raw: unknown): MyLeaveRow | null => {
  const parsed = rawMyLeaveSchema.safeParse(raw);
  if (!parsed.success) return null;
  const r = parsed.data;
  const id = toNumber(r.id);
  if (id === null) return null;
  const from = clean(r.fromDate ?? r.start_date) ?? '';
  const ownerIds = [
    r.user_id,
    r.userId,
    r.employee_id,
    r.employeeId,
    r.applicant_id,
    r.requested_by,
    r.requested_by_id,
  ]
    .map(toNumber)
    .filter((value): value is number => value !== null);
  return {
    request: {
      id,
      leaveType: clean(r.leave_type ?? r.leaveType ?? r.type),
      fromDate: from,
      toDate: clean(r.toDate ?? r.end_date) ?? from,
      reason: clean(r.reason),
      status: toLeaveStatus(r.status),
      remark: clean(r.remark ?? r.review_note),
    },
    ownerIds,
  };
};

/**
 * Only this teacher's own leave. Rows that name a different owner are
 * dropped; rows with no owner field are kept because the backend scoped
 * the list to the signed-in teacher.
 */
export const mapMyLeaveList = (raw: unknown, myIds: readonly number[]): MyLeaveRequest[] => {
  if (!Array.isArray(raw)) return [];
  return raw
    .map(mapMyLeaveRow)
    .filter((row): row is MyLeaveRow => row !== null)
    .filter((row) => row.ownerIds.length === 0 || row.ownerIds.some((id) => myIds.includes(id)))
    .map((row) => row.request);
};

/** Human label for a leave type code: 'casual_leave' -> 'Casual leave'. */
export const leaveTypeLabel = (value: string | null): string | null => {
  const cleanValue = value?.trim().replace(/[_-]+/g, ' ');
  if (!cleanValue || cleanValue.toLowerCase() === 'staff') return null;
  return cleanValue.charAt(0).toUpperCase() + cleanValue.slice(1).toLowerCase();
};

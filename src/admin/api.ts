import { ApiError } from '@teacher/api/client';
import { apiClient } from '@teacher/api/services';
import { toUserFacingError } from '@teacher/utils/errors';

/**
 * Admin API layer. Reuses the shared authenticated client (same token,
 * refresh and backend as Teacher/Parent/Staff) — one login, every role.
 * Responses arrive envelope-unwrapped; list payloads still vary by module
 * (bare array, {rows}, {items}, {data:[...]}), so rows are extracted here once.
 */

export type AdminRecord = Record<string, unknown>;

const ROW_ARRAY_KEYS = [
  // Specific collections first: an aggregate payload must never shadow the
  // per-student dues list it also carries.
  'pendingDues',
  'pending_dues',
  'feeCollection',
  'recentActivity',
  'rows',
  'items',
  'results',
  'records',
  'list',
  'classes',
  'sections',
  'students',
  'parents',
  'guardians',
  'employees',
  'staff',
  'fees',
  'receipts',
  'invoices',
  'dues',
  'conversations',
  'notices',
  'subjects',
  'slots',
  'logs',
  'roles',
] as const;

export function extractRows(payload: unknown, rowsKey?: string): AdminRecord[] {
  if (Array.isArray(payload)) return payload.filter(isRecord);
  if (!isRecord(payload)) return [];
  if (rowsKey) {
    const value = payload[rowsKey];
    if (Array.isArray(value)) return value.filter(isRecord);
    const data = payload.data;
    if (isRecord(data)) return extractRows(data, rowsKey);
    return [];
  }
  for (const key of ROW_ARRAY_KEYS) {
    const value = payload[key];
    if (Array.isArray(value)) return value.filter(isRecord);
  }
  const data = payload.data;
  if (Array.isArray(data)) return data.filter(isRecord);
  if (isRecord(data)) return extractRows(data);
  // Last resort: the first array-of-records value, so a new named
  // collection from the backend is a list, not a silent empty screen.
  for (const value of Object.values(payload)) {
    if (Array.isArray(value) && value.some(isRecord)) return value.filter(isRecord);
  }
  return [];
}

export function isRecord(value: unknown): value is AdminRecord {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

/** First non-empty string/number among candidate keys, for card titles etc. */
export function pickText(row: AdminRecord, keys: readonly string[]): string | null {
  for (const key of keys) {
    const value = row[key];
    if (typeof value === 'string' && value.trim()) return value.trim();
    if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  }
  return null;
}

export function pickNumber(row: AdminRecord, keys: readonly string[]): number | null {
  for (const key of keys) {
    const value = row[key];
    if (typeof value === 'number' && Number.isFinite(value)) return value;
    if (typeof value === 'string' && value.trim() && Number.isFinite(Number(value))) {
      return Number(value);
    }
  }
  return null;
}

export async function fetchRows(
  path: string,
  query?: Record<string, string | number | undefined>,
  rowsKey?: string,
  timeoutMs?: number,
): Promise<AdminRecord[]> {
  const clean: Record<string, string | number> = {};
  for (const [key, value] of Object.entries(query ?? {})) {
    if (value !== undefined && value !== '') clean[key] = value;
  }
  const payload = await apiClient.get<unknown>(
    path,
    clean,
    timeoutMs ? { timeoutMs } : undefined,
  );
  // A 304/empty body is not an empty list. Throw so React Query retries
  // instead of caching a fabricated [] (sections/dues vanished live).
  if (payload === undefined || payload === null) {
    throw new Error('Could not load. Please try again.');
  }
  return extractRows(payload, rowsKey);
}

export async function fetchObject(path: string): Promise<AdminRecord> {
  // Detail/profile reads get a longer budget than list reads: the backend
  // cold-starts on the free tier and a 30s cap surfaced as "could not load".
  const payload = await apiClient.get<unknown>(path, undefined, { timeoutMs: 60_000 });
  if (payload === undefined || payload === null) {
    throw new Error('Could not load. Please try again.');
  }
  return isRecord(payload) ? payload : {};
}

export async function postRecord(
  path: string,
  body: Record<string, unknown>,
): Promise<AdminRecord> {
  const payload = await apiClient.post<unknown>(path, body);
  return isRecord(payload) ? payload : {};
}

export async function patchRecord(
  path: string,
  body: Record<string, unknown>,
): Promise<AdminRecord> {
  const payload = await apiClient.patch<unknown>(path, body);
  return isRecord(payload) ? payload : {};
}

export async function putRecord(
  path: string,
  body: Record<string, unknown>,
): Promise<AdminRecord> {
  const payload = await apiClient.put<unknown>(path, body);
  return isRecord(payload) ? payload : {};
}

export async function deleteRecord(path: string): Promise<AdminRecord> {
  const payload = await apiClient.delete<unknown>(path);
  return isRecord(payload) ? payload : {};
}

export function formatMoney(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—';
  return `₹${Math.round(value).toLocaleString('en-IN')}`;
}

export function formatCount(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—';
  return Math.round(value).toLocaleString('en-IN');
}


/** Short English error for Admin screens; validation reasons stay visible. */
export function adminErrorMessage(error: unknown): string {
  if (error instanceof Error && !(error instanceof ApiError) && error.message) {
    return error.message;
  }
  if (
    error instanceof ApiError &&
    (error.status === 400 || error.status === 409 || error.status === 422) &&
    error.message
  ) {
    return error.message;
  }
  const friendly = toUserFacingError(error);
  return friendly.message;
}

export interface DetailLine {
  label: string;
  value: string;
}

/**
 * Clean profile lines only: an allowlist with human labels. Raw backend
 * columns (student_id, class_section_id, guardian_user_id, timestamps,
 * flags) must never reach a phone screen, whatever the endpoint returns.
 */
const DETAIL_FIELDS: readonly (readonly [string, string])[] = [
  ['full_name', 'Name'],
  ['name', 'Name'],
  ['admission_no', 'Admission No'],
  ['class_name', 'Class'],
  ['section_name', 'Section'],
  ['section', 'Section'],
  ['roll_number', 'Roll No'],
  ['status', 'Status'],
  ['gender', 'Gender'],
  ['date_of_birth', 'Date of Birth'],
  ['dob', 'Date of Birth'],
  ['enrollment_no', 'Enrollment No'],
  ['guardian_name', 'Guardian'],
  ['guardian_relation', 'Relation'],
  ['relation', 'Relation'],
  ['parent_phone', 'Parent Mobile'],
  ['phone', 'Mobile'],
  ['mobile', 'Mobile'],
  ['email', 'Email'],
  ['occupation', 'Occupation'],
  ['designation', 'Designation'],
  ['department', 'Department'],
  ['employee_code', 'Staff Code'],
  ['fee_status_label', 'Fees'],
  ['fees_pending', 'Fees Pending'],
  ['combined_dues', 'Fees Pending'],
  ['total_outstanding', 'Fees Pending'],
  ['pending_amount', 'Fees Pending'],
  ['due_amount', 'Fees Pending'],
  ['balance', 'Fees Pending'],
  ['attendance_percent', 'Attendance'],
  ['enrollment_date', 'Admission Date'],
  ['previous_school', 'Previous School'],
  ['address', 'Address'],
  ['room_name', 'Room'],
  ['teacher_name', 'Class Teacher'],
];

const MONEY_DETAIL_KEYS = new Set([
  'fees_pending',
  'combined_dues',
  'total_outstanding',
  'pending_amount',
  'due_amount',
  'balance',
]);

function detailLabel(key: string): string {
  return key
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function detailValue(value: unknown): string | null {
  if (typeof value === 'string' && value.trim()) {
    const text = value.trim();
    // ISO timestamps read as dates in a profile.
    return /^\d{4}-\d{2}-\d{2}T/.test(text) ? text.slice(0, 10) : text;
  }
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  return null;
}

/**
 * Profile endpoints nest the real record (student profile arrives as
 * { student: {...}, guardians: [...], feeSummary: {...} }), so rendering
 * only top-level scalars showed an almost empty profile. Flatten the
 * nested record first, then summary sections, into readable lines.
 */
export function flattenDetailLines(detail: AdminRecord | undefined, limit = 18): DetailLine[] {
  if (!detail) return [];
  const lines: DetailLine[] = [];
  const seen = new Set<string>();

  const addRecord = (record: AdminRecord) => {
    for (const [key, label] of DETAIL_FIELDS) {
      if (lines.length >= limit || seen.has(label)) continue;
      const value = detailValue(record[key]);
      if (value === null) continue;
      seen.add(label);
      lines.push({
        label,
        value: MONEY_DETAIL_KEYS.has(key)
            ? formatMoney(Number(String(value).replace(/[^0-9.-]/g, '')))
            : key === 'attendance_percent'
              ? `${value}%`
              : key === 'fee_status_label' && /^[0-9]+(\.[0-9]+)?$/.test(value)
                ? formatMoney(Number(value))
                : value,
      });
    }
  };

  // Nested main record first (student / parent / employee ...).
  for (const key of ['student', 'parent', 'guardian', 'employee', 'record', 'data']) {
    const nested = detail[key];
    if (isRecord(nested)) addRecord(nested);
  }
  addRecord(detail);
  // Summary sections and first linked record (guardian, fees, attendance).
  for (const key of ['feeSummary', 'attendanceStats']) {
    const nested = detail[key];
    if (isRecord(nested)) addRecord(nested);
  }
  for (const key of ['guardians', 'siblings', 'children', 'linked_students', 'linkedStudents']) {
    const list = detail[key];
    if (Array.isArray(list) && list.length > 0 && isRecord(list[0])) {
      const first = list[0];
      const name = pickText(first, ['full_name', 'name']);
      const relation = pickText(first, ['guardian_relation', 'relation']);
      const phone = pickText(first, ['phone', 'mobile', 'parent_phone']);
      const parts = [name, relation, phone].filter(Boolean).join(' · ');
      if (parts && lines.length < limit && !seen.has(detailLabel(key))) {
        lines.push({ label: detailLabel(key), value: parts });
      }
    }
  }
  return lines;
}

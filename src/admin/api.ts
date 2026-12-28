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

export function extractRows(payload: unknown): AdminRecord[] {
  if (Array.isArray(payload)) return payload.filter(isRecord);
  if (!isRecord(payload)) return [];
  for (const key of ['rows', 'items', 'results', 'records', 'list', 'pendingDues', 'pending_dues', 'recentActivity']) {
    const value = payload[key];
    if (Array.isArray(value)) return value.filter(isRecord);
  }
  const data = payload.data;
  if (Array.isArray(data)) return data.filter(isRecord);
  if (isRecord(data)) return extractRows(data);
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
): Promise<AdminRecord[]> {
  const clean: Record<string, string | number> = {};
  for (const [key, value] of Object.entries(query ?? {})) {
    if (value !== undefined && value !== '') clean[key] = value;
  }
  const payload = await apiClient.get<unknown>(path, clean);
  return extractRows(payload);
}

export async function fetchObject(path: string): Promise<AdminRecord> {
  // Detail/profile reads get a longer budget than list reads: the backend
  // cold-starts on the free tier and a 30s cap surfaced as "could not load".
  const payload = await apiClient.get<unknown>(path, undefined, { timeoutMs: 60_000 });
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

const DETAIL_SKIP_KEYS = new Set([
  'id',
  'institution_id',
  'user_id',
  'student_id',
  'parent_id',
  'guardian_id',
  'class_id',
  'section_id',
  'academic_year_id',
  'deleted_at',
  'custom_fields',
  'photo_url',
  'profile_photo',
  'degradedSections',
  'invoice_count',
  'has_fee_structure',
  'has_overdue_invoice',
  'att_present',
  'att_absent',
  'att_late',
  'att_leave',
  'att_marked_days',
  'attendance_marked_days',
  'fee_status',
]);

const DETAIL_PREFERRED_KEYS = [
  'full_name',
  'admission_no',
  'class_name',
  'section_name',
  'roll_number',
  'status',
  'gender',
  'date_of_birth',
  'dob',
  'enrollment_no',
  'guardian_name',
  'guardian_relation',
  'parent_phone',
  'phone',
  'mobile',
  'email',
  'fee_status_label',
  'fees_pending',
  'combined_dues',
  'attendance_percent',
  'enrollment_date',
  'previous_school',
  'address',
];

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
    const keys = [
      ...DETAIL_PREFERRED_KEYS.filter((key) => key in record),
      ...Object.keys(record).filter((key) => !DETAIL_PREFERRED_KEYS.includes(key)),
    ];
    for (const key of keys) {
      if (lines.length >= limit || DETAIL_SKIP_KEYS.has(key)) continue;
      const value = detailValue(record[key]);
      if (value === null) continue;
      const label = detailLabel(key);
      if (seen.has(label)) continue;
      seen.add(label);
      lines.push({ label, value });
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
  for (const key of ['guardians', 'siblings']) {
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

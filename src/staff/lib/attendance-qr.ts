import {
  bareRoleCode,
  hasAnyPermission,
  permissionSetOf,
  roleCodesOf,
  type AuthLike,
} from '@shared/auth/permissions';

/**
 * Principal dynamic QR staff attendance (pure logic, unit-tested).
 *
 * Flow: Principal/Admin displays a QR that changes every 10 seconds
 * (POST /staff-attendance/display-qr). Staff scan it in the app
 * (POST /staff-attendance/scan) with their device location. There is no
 * employee "My QR" in this flow.
 */

export const DISPLAY_QR_REFRESH_SECONDS = 10;

export const DISPLAY_QR_PERMISSIONS = [
  'staff_attendance.display_qr',
  'staff_attendance.display',
  'staff_attendance.qr_display',
  'staff_attendance.manage',
] as const;

const DISPLAY_ROLES = new Set(['admin', 'super_admin', 'principal', 'vice_principal']);

/**
 * Who may display the attendance QR. Fail closed: only Admin/Principal
 * roles or an explicit display/manage permission. A teacher (even with
 * attendance.view) never sees it. An explicit deny wins over role/allow.
 */
export function canDisplayAttendanceQr(user: AuthLike | null | undefined): boolean {
  if (!user) return false;
  const { deny } = permissionSetOf(user);
  for (const denied of deny) {
    const [module, action] = denied.split('.');
    if (module === '*' || module === 'staff_attendance') {
      if (
        action === undefined ||
        action === '*' ||
        action === 'display_qr' ||
        action === 'display' ||
        action === 'qr_display' ||
        action === 'manage'
      ) {
        return false;
      }
    }
  }
  if (roleCodesOf(user).some((code) => DISPLAY_ROLES.has(bareRoleCode(code)))) return true;
  // hasAnyPermission also returns true for admin role (already covered);
  // for everyone else it needs an explicit grant.
  return hasAnyPermission(user, DISPLAY_QR_PERMISSIONS);
}

export interface DisplayQr {
  token: string;
  qrPayload: string;
  expiresAt: string | null;
  refreshAfterSeconds: number;
  schoolName: string | null;
  serverTime: string | null;
}

function isRow(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function text(row: Record<string, unknown>, keys: readonly string[]): string | null {
  for (const key of keys) {
    const value = row[key];
    if (typeof value === 'string' && value.trim()) return value.trim();
    if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  }
  return null;
}

function unwrap(payload: unknown): Record<string, unknown> {
  if (!isRow(payload)) return {};
  return isRow(payload.data) ? payload.data : payload;
}

/** Parse POST /staff-attendance/display-qr. Null when no usable QR. */
export function parseDisplayQr(payload: unknown): DisplayQr | null {
  const row = unwrap(payload);
  const qrPayload = text(row, ['qr_payload', 'qrPayload', 'payload', 'qr_code', 'qr']);
  const token = text(row, ['token']) ?? (qrPayload ? extractScanToken(qrPayload) : null);
  const shown = qrPayload ?? token;
  if (!shown || !token) return null;
  const refreshRaw = row.refresh_after_seconds ?? row.refreshAfterSeconds;
  const refresh =
    typeof refreshRaw === 'number' && Number.isFinite(refreshRaw) && refreshRaw > 0
      ? Math.min(Math.max(Math.round(refreshRaw), 3), 60)
      : DISPLAY_QR_REFRESH_SECONDS;
  return {
    token,
    qrPayload: shown,
    expiresAt: text(row, ['expires_at', 'expiresAt', 'expiry']),
    refreshAfterSeconds: refresh,
    schoolName: text(row, ['school_name', 'schoolName', 'institution_name']),
    serverTime: text(row, ['server_time', 'serverTime']),
  };
}

/**
 * Token from whatever the camera read / user pasted: a raw token, a JSON
 * payload ({token:...}), or a URL with ?token=. Returns '' when empty.
 */
export function extractScanToken(raw: string): string {
  const value = raw.trim();
  if (!value) return '';
  if (value.startsWith('{')) {
    try {
      const parsed: unknown = JSON.parse(value);
      if (isRow(parsed)) {
        return text(parsed, ['token', 'qr_token', 'code']) ?? '';
      }
    } catch {
      // Not JSON after all; fall through to raw.
    }
  }
  const queryMatch = /[?&](?:token|code)=([^&\s]+)/.exec(value);
  if (queryMatch?.[1]) {
    try {
      return decodeURIComponent(queryMatch[1]).trim();
    } catch {
      return queryMatch[1].trim();
    }
  }
  return value;
}

export type ScanAction = 'check_in' | 'check_out' | 'duplicate' | 'already_done';

export interface ScanAttendance {
  date: string | null;
  checkIn: string | null;
  checkOut: string | null;
  status: string | null;
  locationFlag: string | null;
  distanceMeters: number | null;
}

export interface ScanQrResult {
  action: ScanAction;
  message: string | null;
  attendance: ScanAttendance;
}

/** Parse POST /staff-attendance/scan. Unknown actions fail safe as duplicate. */
export function parseScanQrResult(payload: unknown): ScanQrResult {
  const row = unwrap(payload);
  const rawAction = (text(row, ['action', 'result', 'status']) ?? '').toLowerCase();
  const action: ScanAction =
    rawAction === 'check_in' || rawAction === 'checked_in' || rawAction === 'checkin'
      ? 'check_in'
      : rawAction === 'check_out' || rawAction === 'checked_out' || rawAction === 'checkout'
        ? 'check_out'
        : rawAction === 'already_done' || rawAction === 'already_completed' || rawAction === 'done'
          ? 'already_done'
          : 'duplicate';
  const att = isRow(row.attendance) ? row.attendance : {};
  const distanceRaw = att.distance_meters ?? att.distanceMeters;
  return {
    action,
    message: text(row, ['message']),
    attendance: {
      date: text(att, ['date']),
      checkIn: text(att, ['check_in', 'checkIn']),
      checkOut: text(att, ['check_out', 'checkOut']),
      status: text(att, ['status']),
      locationFlag: text(att, ['location_flag', 'locationFlag']),
      distanceMeters:
        typeof distanceRaw === 'number' && Number.isFinite(distanceRaw)
          ? Math.round(distanceRaw)
          : null,
    },
  };
}

export interface ScanResultCopy {
  title: string;
  detail: string;
  tone: 'good' | 'warn';
}

/** Short, clear result text for the scan screen. Times pre-formatted by caller. */
export function scanResultCopy(
  result: ScanQrResult,
  formatTime: (value: string | null) => string,
): ScanResultCopy {
  const { attendance } = result;
  const inTime = formatTime(attendance.checkIn);
  const outTime = formatTime(attendance.checkOut);
  const locationNote = locationFlagNote(attendance.locationFlag, attendance.distanceMeters);
  const join = (parts: (string | null | undefined)[]) =>
    parts.filter((part) => part && part.trim()).join(' · ');

  switch (result.action) {
    case 'check_in':
      return {
        title: inTime ? `Checked in at ${inTime}` : 'Checked in',
        detail: join([result.message ?? 'Attendance saved.', locationNote]),
        tone: 'good',
      };
    case 'check_out':
      return {
        title: outTime ? `Checked out at ${outTime}` : 'Checked out',
        detail: join([
          inTime && outTime ? `${inTime} to ${outTime}` : (result.message ?? 'Attendance saved.'),
          locationNote,
        ]),
        tone: 'good',
      };
    case 'already_done':
      return {
        title: 'Done for today',
        detail: join([
          inTime && outTime
            ? `${inTime} to ${outTime}`
            : (result.message ?? 'Check-in and check-out are already saved.'),
          locationNote,
        ]),
        tone: 'warn',
      };
    case 'duplicate':
    default:
      return {
        title: 'Already marked',
        detail: join([
          result.message ?? 'This scan was already saved. No change made.',
          inTime ? `Checked in at ${inTime}` : null,
          locationNote,
        ]),
        tone: 'warn',
      };
  }
}

/** Plain words for the backend location flag; null when nothing to say. */
export function locationFlagNote(
  flag: string | null | undefined,
  distanceMeters?: number | null,
): string | null {
  const value = (flag ?? '').trim().toLowerCase();
  if (!value || value === 'ok' || value === 'inside' || value === 'within' || value === 'none') {
    return null;
  }
  const distance =
    typeof distanceMeters === 'number' && Number.isFinite(distanceMeters)
      ? ` (${Math.round(distanceMeters)} m from school)`
      : '';
  if (value.includes('outside') || value.includes('far') || value.includes('away')) {
    return `Location looks outside school${distance}. Office may check.`;
  }
  if (value.includes('denied') || value.includes('no_location') || value.includes('missing')) {
    return 'Location was not shared. Office may check.';
  }
  if (value.includes('unavailable') || value.includes('unknown')) {
    return 'Location could not be read. Office may check.';
  }
  return `Location flagged${distance}. Office may check.`;
}

/** True when the backend says the QR expired — staff must scan the new one. */
export function isExpiredQrError(status: number, message: string | null | undefined): boolean {
  const textValue = (message ?? '').toLowerCase();
  if (textValue.includes('expired') || textValue.includes('expiry')) return true;
  return status === 410;
}

/**
 * Seconds left to show on the display screen. Uses expires_at when the
 * backend sent it, else counts down from when the QR was fetched.
 */
export function displayCountdownSeconds(input: {
  expiresAt: string | null;
  fetchedAtMs: number;
  refreshAfterSeconds: number;
  nowMs: number;
}): number {
  const expiryMs = input.expiresAt ? Date.parse(input.expiresAt) : NaN;
  const deadline = Number.isFinite(expiryMs)
    ? expiryMs
    : input.fetchedAtMs + input.refreshAfterSeconds * 1000;
  return Math.max(0, Math.ceil((deadline - input.nowMs) / 1000));
}

/** Refresh is due at/after the refresh interval or once expired. */
export function displayRefreshDue(input: {
  expiresAt: string | null;
  fetchedAtMs: number;
  refreshAfterSeconds: number;
  nowMs: number;
}): boolean {
  if (input.nowMs - input.fetchedAtMs >= input.refreshAfterSeconds * 1000) return true;
  return displayCountdownSeconds(input) <= 0;
}

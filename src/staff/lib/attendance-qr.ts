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
  /** Hard geofence: false = admin has not set school location yet. Null = backend did not say. */
  schoolLocationConfigured: boolean | null;
}

/** Exact hard-geofence wording shown to staff before they scan. */
export const SCAN_LOCATION_NOTICE =
  'Your location is checked when you scan. You must be at school to mark attendance. Please allow location.';

/** Exact warning on the Display QR screen until school location is set. */
export const SCHOOL_LOCATION_WARNING =
  'Set school location first. Staff attendance cannot be marked until location is set.';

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
    schoolLocationConfigured:
      typeof row.school_location_configured === 'boolean'
        ? row.school_location_configured
        : typeof row.schoolLocationConfigured === 'boolean'
          ? row.schoolLocationConfigured
          : null,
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
    return `Location looks outside school${distance}.`;
  }
  if (value.includes('denied') || value.includes('no_location') || value.includes('missing')) {
    return 'Location was not shared.';
  }
  if (value.includes('unavailable') || value.includes('unknown')) {
    return 'Location could not be read.';
  }
  return `Location flagged${distance}.`;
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

/**
 * Hard geofence: school location setup (pure logic, unit-tested).
 * GET/PUT /staff-attendance/school-location
 * { latitude, longitude, radius_meters, configured }.
 */

export const SCHOOL_RADIUS_DEFAULT_METERS = 200;
export const SCHOOL_RADIUS_MIN_METERS = 50;
export const SCHOOL_RADIUS_MAX_METERS = 2000;
export const SCHOOL_RADIUS_STEP_METERS = 50;

export interface SchoolLocation {
  latitude: number | null;
  longitude: number | null;
  radiusMeters: number;
  configured: boolean;
}

function numberValue(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim()) {
    const parsed = Number(value.trim());
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

export function clampSchoolRadius(radiusMeters: number): number {
  if (!Number.isFinite(radiusMeters)) return SCHOOL_RADIUS_DEFAULT_METERS;
  return Math.min(
    SCHOOL_RADIUS_MAX_METERS,
    Math.max(SCHOOL_RADIUS_MIN_METERS, Math.round(radiusMeters)),
  );
}

/** Stepper move, clamped to 50-2000 m. */
export function stepSchoolRadius(currentMeters: number, steps: number): number {
  return clampSchoolRadius(currentMeters + steps * SCHOOL_RADIUS_STEP_METERS);
}

/** Parse GET/PUT /staff-attendance/school-location. Never throws. */
export function parseSchoolLocation(payload: unknown): SchoolLocation {
  const row = unwrap(payload);
  const latitude = numberValue(row.latitude ?? row.lat);
  const longitude = numberValue(row.longitude ?? row.lng ?? row.lon);
  const radiusRaw = numberValue(row.radius_meters ?? row.radiusMeters ?? row.radius);
  const hasPoint =
    latitude !== null &&
    longitude !== null &&
    latitude >= -90 &&
    latitude <= 90 &&
    longitude >= -180 &&
    longitude <= 180;
  return {
    latitude: hasPoint ? latitude : null,
    longitude: hasPoint ? longitude : null,
    radiusMeters: clampSchoolRadius(radiusRaw ?? SCHOOL_RADIUS_DEFAULT_METERS),
    configured: typeof row.configured === 'boolean' ? row.configured && hasPoint : hasPoint,
  };
}

export type SchoolLocationInput =
  | { ok: true; latitude: number; longitude: number; radiusMeters: number }
  | { ok: false; error: string };

/** Validate the setup form before PUT. Short, plain errors for the admin. */
export function validateSchoolLocationInput(input: {
  latitude: string;
  longitude: string;
  radiusMeters: number;
}): SchoolLocationInput {
  const latitude = numberValue(input.latitude);
  const longitude = numberValue(input.longitude);
  if (latitude === null || longitude === null) {
    return {
      ok: false,
      error:
        'Set the school point first. Tap the map, use current location, or enter latitude and longitude.',
    };
  }
  if (latitude < -90 || latitude > 90) {
    return { ok: false, error: 'Latitude must be between -90 and 90.' };
  }
  if (longitude < -180 || longitude > 180) {
    return { ok: false, error: 'Longitude must be between -180 and 180.' };
  }
  if (
    !Number.isFinite(input.radiusMeters) ||
    input.radiusMeters < SCHOOL_RADIUS_MIN_METERS ||
    input.radiusMeters > SCHOOL_RADIUS_MAX_METERS
  ) {
    return {
      ok: false,
      error: `Radius must be between ${SCHOOL_RADIUS_MIN_METERS} and ${SCHOOL_RADIUS_MAX_METERS} metres.`,
    };
  }
  return {
    ok: true,
    latitude,
    longitude,
    radiusMeters: Math.round(input.radiusMeters),
  };
}

/** Backend scan error codes for the hard geofence. */
export type GeofenceErrorCode =
  'LOCATION_REQUIRED' | 'SCHOOL_LOCATION_NOT_SET' | 'OUTSIDE_SCHOOL_LOCATION';

const GEOFENCE_CODES: readonly GeofenceErrorCode[] = [
  'LOCATION_REQUIRED',
  'SCHOOL_LOCATION_NOT_SET',
  'OUTSIDE_SCHOOL_LOCATION',
];

/**
 * Find a geofence code wherever the backend put it: a code field, or inside
 * the error message text. Null when the error is something else.
 */
export function geofenceErrorCode(
  backendCode: string | null | undefined,
  message: string | null | undefined,
): GeofenceErrorCode | null {
  const haystack = `${backendCode ?? ''} ${message ?? ''}`.toUpperCase();
  for (const code of GEOFENCE_CODES) {
    if (haystack.includes(code)) return code;
  }
  return null;
}

/** Plain words for a blocked scan. Null when the code is not a geofence block. */
export function scanGeofenceErrorCopy(
  backendCode: string | null | undefined,
  message: string | null | undefined,
  distanceMeters?: number | null,
): string | null {
  const code = geofenceErrorCode(backendCode, message);
  if (!code) return null;
  switch (code) {
    case 'LOCATION_REQUIRED':
      return 'Location is required to mark attendance. Please allow location for InstiFlow, then scan the new QR.';
    case 'SCHOOL_LOCATION_NOT_SET':
      return 'School location is not set yet. Ask Admin or Principal to set school location, then scan again. Attendance not marked.';
    case 'OUTSIDE_SCHOOL_LOCATION': {
      const distance =
        typeof distanceMeters === 'number' && Number.isFinite(distanceMeters)
          ? ` (about ${Math.round(distanceMeters)} m away)`
          : '';
      return `You are outside school location${distance}. Attendance not marked.`;
    }
  }
}

/** True only for the backend SCHOOL_LOCATION_NOT_SET block. */
export function isSchoolLocationNotSetCode(
  backendCode: string | null | undefined,
  message: string | null | undefined,
): boolean {
  return geofenceErrorCode(backendCode, message) === 'SCHOOL_LOCATION_NOT_SET';
}

export type DisplayQrGate = 'setup' | 'show_qr' | 'checking';

/**
 * Display QR gate (fail closed): the QR is shown only after the saved
 * school location is confirmed. Unset location, a display-qr payload
 * saying location is not configured, or a SCHOOL_LOCATION_NOT_SET error
 * all mean setup first — no QR, token, or countdown. Unknown state is
 * still checking, never a QR on guesswork.
 */
export function resolveDisplayQrGate(input: {
  locationConfigured: boolean | null | undefined;
  qrSchoolLocationConfigured?: boolean | null;
  backendCode?: string | null;
  errorMessage?: string | null;
}): DisplayQrGate {
  if (isSchoolLocationNotSetCode(input.backendCode, input.errorMessage)) return 'setup';
  if (input.locationConfigured === false || input.qrSchoolLocationConfigured === false) {
    return 'setup';
  }
  if (input.locationConfigured === true) return 'show_qr';
  return 'checking';
}

/** Short saved-location line shown under the QR. Null when not set. */
export function schoolLocationSummary(location: SchoolLocation | null | undefined): string | null {
  if (!location?.configured) return null;
  if (location.latitude !== null && location.longitude !== null) {
    return `${location.latitude.toFixed(6)}, ${location.longitude.toFixed(6)} · within ${location.radiusMeters} m`;
  }
  return `Within ${location.radiusMeters} m`;
}

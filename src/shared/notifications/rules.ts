/**
 * Pure helpers for shared push registration + notification inbox.
 * Nothing here touches the phone or the network, so all of it is tested.
 *
 * Backend contract (Send Update push + app presence, live):
 * - POST   /api/notifications/push-token { token|null, platform, device_id,
 *          device_name, app_version, app_build, push_status, push_error, role }
 *          A missing/null token is a PRESENCE registration: this phone uses
 *          the app and reads the inbox, even when push permission is denied
 *          or no FCM/native token can be issued. Presence is registered
 *          FIRST on every login/session restore/role switch, then push is
 *          attempted and, on success, registered again with the token.
 *          (Alias /devices/register may exist; the primary endpoint above
 *          is what the app uses, tolerantly.)
 * - DELETE /api/notifications/push-token (same body; token may be null to
 *          deactivate a presence-only device on logout)
 * - GET    /api/notifications/inbox -> list (array or { items | rows | notifications | data })
 * - POST   /api/notifications/inbox/read { ids: [...] } or { all: true }
 * The client stays tolerant: if the endpoint is missing on an older
 * backend (404/405/501) it falls back to the older per-role push-token
 * endpoints (POST /api/teacher/push-token for staff roles,
 * /api/parent/push-token for parents) so devices still register instead
 * of "No app device registered".
 */

export type PushPermission = 'unknown' | 'granted' | 'denied' | 'unavailable';
export type PushPlatform = 'ios' | 'android' | 'web';

/**
 * Why push is (or is not) working on this phone, sent as `push_status`
 * with every presence/token registration and shown in the inbox.
 * - granted: token registered, push on
 * - denied: user said no in phone settings
 * - unknown: not asked / not attempted yet (first presence call)
 * - unavailable: web, simulator, Expo Go, or no notifications module
 * - token_failed: permission ok but no token (e.g. no FCM in the build)
 * - setup: app build missing push setup (no EAS project id)
 * - opted_out: teacher switched alerts off in the app
 */
export type PushStatus =
  'granted' | 'denied' | 'unknown' | 'unavailable' | 'token_failed' | 'setup' | 'opted_out';

/** Every experience that must register this phone for push. */
export const PUSH_ROLES = [
  'admin',
  'office',
  'teacher',
  'parent',
  'driver',
  'bus_attendant',
  'support',
  'staff',
] as const;
export type PushRole = (typeof PUSH_ROLES)[number];

export const isPushRole = (value: unknown): value is PushRole =>
  typeof value === 'string' && (PUSH_ROLES as readonly string[]).includes(value);

/** "Not asked yet" counts as unknown so we may ask once; only a final no is denied. */
export function permissionFrom(result: {
  granted: boolean;
  canAskAgain: boolean;
  status: string;
}): PushPermission {
  if (result.granted || result.status === 'granted') return 'granted';
  if (result.status === 'denied' && !result.canAskAgain) return 'denied';
  return 'unknown';
}

/** Expo push tokens look like ExponentPushToken[xxxx] (or ExpoPushToken[xxxx]). */
/** InstiFlow coral: notification tint when a school has no valid theme colour. */
export const FALLBACK_PUSH_ACCENT = '#FF4F2E';

const HEX_COLOUR = /^#[0-9a-fA-F]{6}$/;

/**
 * First valid #RRGGBB among the candidates, uppercased; coral otherwise.
 * Used for the Android channel light colour / icon tint so it follows the
 * school theme colour (live brand_color first, then this build's school
 * accent) and never hands Android an invalid colour string.
 */
export function pushAccentColor(...candidates: unknown[]): string {
  for (const c of candidates) {
    if (typeof c === 'string' && HEX_COLOUR.test(c.trim())) return c.trim().toUpperCase();
  }
  return FALLBACK_PUSH_ACCENT;
}

export const isExpoPushToken = (value: unknown): value is string =>
  typeof value === 'string' && /^Expo(nent)?PushToken\[[^\]\s]+\]$/.test(value);

export interface DevicePayload {
  /** Expo push token, or null for a presence-only (inbox device) registration. */
  token: string | null;
  platform: PushPlatform;
  device_id: string;
  device_name: string | null;
  app_version: string | null;
  app_build: string | null;
  push_status: PushStatus;
  push_error: string | null;
  role: PushRole | null;
}

export interface DevicePayloadOptions {
  appBuild?: string | null;
  pushStatus?: PushStatus;
  pushError?: string | null;
  role?: PushRole | null;
}

/**
 * Short, safe error text for push_error / local storage. Never a stack.
 * Keeps the exact native/Expo message (plus its error code when present):
 * "token_failed" alone cannot tell a missing FCM setup from a Play
 * services outage, and the status card shows this text verbatim.
 */
export function shortPushError(value: unknown): string | null {
  const record =
    value && typeof value === 'object' ? (value as Record<string, unknown>) : null;
  const text =
    typeof value === 'string'
      ? value
      : value instanceof Error
        ? value.message
        : record && 'message' in record
          ? String(record.message ?? '')
          : '';
  const code =
    record && typeof record.code === 'string' && record.code.trim() ? record.code.trim() : '';
  const clean = text.replace(/\s+/g, ' ').trim();
  const combined = code && !clean.includes(code) ? `${code}: ${clean}` : clean;
  const sliced = combined.slice(0, 300).trim();
  return sliced ? sliced : null;
}

/**
 * Body of POST/DELETE /notifications/push-token. A null token builds a
 * PRESENCE payload (app/inbox device, no push). Null return only when the
 * server would reject it: bad non-null token, unknown platform, no device id.
 */
export function buildDevicePayload(
  token: string | null,
  platform: string,
  deviceId: string,
  deviceName?: string | null,
  appVersion?: string | null,
  options: DevicePayloadOptions = {},
): DevicePayload | null {
  if (token !== null && !isExpoPushToken(token)) return null;
  if (platform !== 'ios' && platform !== 'android' && platform !== 'web') return null;
  if (token !== null && platform === 'web') return null;
  if (!deviceId.trim()) return null;
  return {
    token,
    platform,
    device_id: deviceId,
    device_name: deviceName?.trim() ? deviceName.trim() : null,
    app_version: appVersion?.trim() ? appVersion.trim() : null,
    app_build: options.appBuild?.trim() ? options.appBuild.trim() : null,
    push_status: options.pushStatus ?? (token ? 'granted' : 'unknown'),
    push_error: shortPushError(options.pushError ?? null),
    role: options.role ?? null,
  };
}

/** Presence payload: same endpoint, token null, status/error explain push. */
export function buildPresencePayload(
  platform: string,
  deviceId: string,
  deviceName: string | null,
  appVersion: string | null,
  options: DevicePayloadOptions = {},
): DevicePayload | null {
  return buildDevicePayload(null, platform, deviceId, deviceName, appVersion, options);
}

/** Body of POST /notifications/inbox/read for one item; numeric ids stay numeric. */
export function inboxReadBody(id: string): { ids: (number | string)[] } {
  return { ids: [/^\d+$/.test(id) ? Number(id) : id] };
}

/** Older endpoint used only if /notifications/push-token is missing (older backend). */
export function legacyPushPath(role: PushRole): string {
  return role === 'parent' ? '/parent/push-token' : '/teacher/push-token';
}

/** True when the devices endpoint simply is not there yet, so a fallback may work. */
export const shouldFallbackToLegacy = (status: unknown): boolean =>
  status === 404 || status === 405 || status === 501;

/**
 * Which account this phone's token is currently bound to. Registration is
 * bound to user + school + device; a different user or school on the same
 * phone must reassign (old binding removed first, then the new one saved).
 */
export interface PushBinding {
  userId: string;
  schoolId: string | null;
  role: PushRole;
  /** Null when only presence (inbox device) is registered, no push token. */
  token: string | null;
  deviceId: string;
  pushStatus?: PushStatus;
  pushError?: string | null;
}

export function parseBinding(raw: string | null | undefined): PushBinding | null {
  if (!raw) return null;
  try {
    const data: unknown = JSON.parse(raw);
    if (typeof data !== 'object' || data === null) return null;
    const record = data as Record<string, unknown>;
    if (typeof record.userId !== 'string' || !record.userId) return null;
    if (!isPushRole(record.role)) return null;
    if (record.token !== null && record.token !== undefined && !isExpoPushToken(record.token)) {
      return null;
    }
    if (typeof record.deviceId !== 'string' || !record.deviceId) return null;
    const schoolId =
      typeof record.schoolId === 'string' && record.schoolId ? record.schoolId : null;
    const statuses: PushStatus[] = [
      'granted',
      'denied',
      'unknown',
      'unavailable',
      'token_failed',
      'setup',
      'opted_out',
    ];
    const binding: PushBinding = {
      userId: record.userId,
      schoolId,
      role: record.role,
      token: isExpoPushToken(record.token) ? record.token : null,
      deviceId: record.deviceId,
    };
    if (statuses.includes(record.pushStatus as PushStatus)) {
      binding.pushStatus = record.pushStatus as PushStatus;
    }
    const pushError = shortPushError(record.pushError ?? null);
    if (pushError) binding.pushError = pushError;
    return binding;
  } catch {
    return null;
  }
}

export const serializeBinding = (binding: PushBinding): string => JSON.stringify(binding);

/** True when the saved binding belongs to somebody else (login switch / other school). */
export function bindingNeedsReassign(
  saved: PushBinding | null,
  next: { userId: string; schoolId: string | null },
): boolean {
  if (!saved) return false;
  return saved.userId !== next.userId || saved.schoolId !== next.schoolId;
}

/** SecureStore keys. Device id survives logout; binding/asked do not leak across users. */
export const PUSH_STORAGE_KEYS = {
  deviceId: 'if.push.deviceId',
  binding: 'if.push.binding',
  /** Last presence/push status+error, kept locally for the inbox line. */
  status: 'if.push.status',
  askedPrefix: 'if.push.asked.',
} as const;

export const askedKey = (userId: string): string => `${PUSH_STORAGE_KEYS.askedPrefix}${userId}`;

/** Teacher Me-tab switch ("alerts off on this phone") — shared registration respects it. */
export const teacherOptOutKey = (userId: string): string => `ift.push.off.${userId}`;

/** Random-enough stable device id, generated once and kept in SecureStore. */
export function newDeviceId(now: number, random: number): string {
  const rand = Math.floor(Math.abs(random) * 0xffffffff)
    .toString(16)
    .padStart(8, '0');
  return `dev-${now.toString(36)}-${rand}`;
}

export interface InboxItem {
  id: string;
  title: string;
  body: string | null;
  category: string | null;
  createdAt: string | null;
  read: boolean;
}

const asRecord = (value: unknown): Record<string, unknown> | null =>
  typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;

function pickString(record: Record<string, unknown>, keys: readonly string[]): string | null {
  for (const key of keys) {
    const value = record[key];
    if (typeof value === 'string' && value.trim()) return value.trim();
    if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  }
  return null;
}

function isRead(record: Record<string, unknown>): boolean {
  if (record.read === true || record.is_read === true || record.isRead === true) return true;
  if (typeof record.read_at === 'string' && record.read_at) return true;
  if (typeof record.readAt === 'string' && record.readAt) return true;
  if (typeof record.status === 'string' && record.status.toLowerCase() === 'read') return true;
  return false;
}

function parseInboxItem(value: unknown, index: number): InboxItem | null {
  const record = asRecord(value);
  if (!record) return null;
  const title = pickString(record, ['title', 'heading', 'subject']);
  const body = pickString(record, ['body', 'message', 'content', 'description']);
  if (!title && !body) return null;
  return {
    id: pickString(record, ['id', 'notification_id', 'notice_id']) ?? `item-${index}`,
    title: title ?? 'School update',
    body,
    category: pickString(record, ['category', 'type', 'audience_type']),
    createdAt: pickString(record, ['created_at', 'published_at', 'sent_at', 'date']),
    read: isRead(record),
  };
}

/**
 * Reads an inbox payload of any of the shapes the backend has used:
 * bare array, { items | rows | notifications | notices | data: [...] },
 * or one level of { data: { items: [...] } }. Odd shapes give [].
 */
export function parseInbox(payload: unknown): InboxItem[] {
  const rows = extractInboxRows(payload);
  const items: InboxItem[] = [];
  rows.forEach((row, index) => {
    const item = parseInboxItem(row, index);
    if (item) items.push(item);
  });
  return items;
}

function extractInboxRows(payload: unknown): unknown[] {
  if (Array.isArray(payload)) return payload;
  const record = asRecord(payload);
  if (!record) return [];
  for (const key of ['items', 'rows', 'notifications', 'notices', 'results', 'list']) {
    const value = record[key];
    if (Array.isArray(value)) return value;
  }
  const data = record.data;
  if (Array.isArray(data)) return data;
  const nested = asRecord(data);
  if (nested) return extractInboxRows(nested);
  return [];
}

export const unreadCount = (items: readonly InboxItem[]): number =>
  items.filter((item) => !item.read).length;

/** Local read marking so the list updates even before the server confirms. */
export function markRead(items: readonly InboxItem[], id: string): InboxItem[] {
  return items.map((item) => (item.id === id ? { ...item, read: true } : item));
}

export const markAllRead = (items: readonly InboxItem[]): InboxItem[] =>
  items.map((item) => ({ ...item, read: true }));

export interface RegistrationStatus {
  presenceRegistered: boolean;
  /** True only when a push token is registered with the backend. */
  registered: boolean;
  pushStatus: PushStatus;
  pushError?: string | null;
  /** Why presence registration failed, when it did (never silent). */
  presenceError?: string | null;
  /** Why the last shared-inbox load failed, when it did (never silent). */
  inboxError?: string | null;
}

/**
 * Plain-English registration line for the inbox/profile, every role:
 * "App connected · Push on", "App connected · Push off", or
 * "App connected · Push unavailable", with a short reason.
 */
export function registrationStatusLine(status: RegistrationStatus): {
  title: string;
  detail: string;
} {
  const app = status.presenceRegistered ? 'App connected' : 'App not connected';
  // Presence/inbox failures are part of the status line, not silent state:
  // a phone can have push on yet have failed to load the inbox, or have
  // failed presence registration for a reason the user can act on.
  const extras = [
    !status.presenceRegistered && status.presenceError ? status.presenceError : null,
    status.presenceRegistered && status.presenceError
      ? `This phone's registration could not be updated. ${status.presenceError}`
      : null,
    status.inboxError ? `Some school updates could not load. ${status.inboxError}` : null,
  ].filter((part): part is string => Boolean(part));
  if (status.registered && status.pushStatus === 'granted') {
    return {
      title: `${app} · Push on`,
      detail: ['School updates will reach this phone.', ...extras].join(' '),
    };
  }
  // The exact token/setup error from the phone wins over the generic line:
  // it is the only thing that distinguishes missing FCM setup, a package
  // mismatch and a Play services failure. Generic text is the fallback.
  const exactError = shortPushError(status.pushError ?? null);
  const reason =
    status.pushStatus === 'denied'
      ? 'Notifications are off for InstiFlow in phone settings.'
      : status.pushStatus === 'opted_out'
        ? 'Alerts are switched off in this app.'
        : (exactError ??
          (status.pushStatus === 'setup'
            ? 'Push is not set up in this app build yet.'
            : status.pushStatus === 'token_failed'
              ? 'This phone could not get a push token. The app build may be missing push setup.'
              : status.pushStatus === 'unavailable'
                ? 'Push is not available on this device or app build.'
                : 'Push is not on yet on this phone.'));
  const push =
    status.pushStatus === 'denied' || status.pushStatus === 'opted_out'
      ? 'Push off'
      : status.pushStatus === 'unknown'
        ? 'Push off'
        : 'Push unavailable';
  const detail = status.presenceRegistered
    ? `${reason} Updates still show here in the app.`
    : status.presenceError
      ? `${reason}`
      : `Could not register this phone with the school. Check your internet and tap Retry. ${reason}`;
  return { title: `${app} · ${push}`, detail: [detail, ...extras].join(' ') };
}

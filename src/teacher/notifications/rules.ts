/**
 * Pure helpers for push notifications. Nothing in here touches the phone, so all of it is tested.
 * Server side: backend PR #24 (staff-push). It sends `data: { type, route, studentId? }` where `type` and `route`
 * are both one of the five staff categories below.
 */

export type PushPermission = 'unknown' | 'granted' | 'denied' | 'unavailable';
export type PushPlatform = 'ios' | 'android';

/**
 * The only screens a notification may open. A push payload is data from the network, so it never decides the
 * destination on its own: it names a category, and the category maps to a screen here. Anything else is ignored
 * and the app just opens. `leave` opens the Leave screen.
 */
export const PUSH_ROUTES = {
  messages: '/teacher/(app)/(tabs)/messages',
  leave: '/teacher/(app)/leave',
  notices: '/teacher/(app)/notifications',
  exams: '/teacher/(app)/exams',
  schedule: '/teacher/(app)/(tabs)/schedule',
} as const;

export type PushRouteKey = keyof typeof PUSH_ROUTES;
export type PushHref = (typeof PUSH_ROUTES)[PushRouteKey];

export const isPushRouteKey = (value: unknown): value is PushRouteKey =>
  typeof value === 'string' && Object.prototype.hasOwnProperty.call(PUSH_ROUTES, value);

export interface PushData {
  /** Category (allowlisted) or null. */
  key: PushRouteKey | null;
  href: PushHref | null;
  studentId: number | null;
}

/** Reads a notification's `data` safely. Odd shapes give nulls, never throw. `route` wins over `type`. */
export function parsePushData(data: unknown): PushData {
  const empty: PushData = { key: null, href: null, studentId: null };
  if (typeof data !== 'object' || data === null) return empty;
  const record = data as Record<string, unknown>;
  const key = isPushRouteKey(record.route) ? record.route : isPushRouteKey(record.type) ? record.type : null;
  const rawId = typeof record.studentId === 'string' ? Number(record.studentId) : record.studentId;
  const studentId = typeof rawId === 'number' && Number.isInteger(rawId) && rawId > 0 ? rawId : null;
  return { key, href: key ? PUSH_ROUTES[key] : null, studentId };
}

/**
 * The permission result from the phone, as one of our states. "Not asked yet" and "denied but the phone will
 * still show the prompt" both count as unknown, so the switch can ask. Only a final no is denied.
 */
export function permissionFrom(result: { granted: boolean; canAskAgain: boolean; status: string }): PushPermission {
  if (result.granted || result.status === 'granted') return 'granted';
  if (result.status === 'denied' && !result.canAskAgain) return 'denied';
  return 'unknown';
}

/** Expo push tokens look like ExponentPushToken[xxxx] (or ExpoPushToken[xxxx]). */
export const isExpoPushToken = (value: unknown): value is string =>
  typeof value === 'string' && /^Expo(nent)?PushToken\[[^\]\s]+\]$/.test(value);

export interface RegisterPayload {
  token: string;
  platform: PushPlatform;
}

/** Body of POST /teacher/push-token. Returns null for a token or platform the server would not accept. */
export function buildRegisterPayload(token: string, platform: string): RegisterPayload | null {
  if (!isExpoPushToken(token)) return null;
  if (platform !== 'ios' && platform !== 'android') return null;
  return { token, platform };
}

/** First query-key segments to refresh when a notification of this category arrives. */
export function refreshScopes(key: PushRouteKey): readonly string[] {
  switch (key) {
    case 'messages':
      return ['inbox'];
    case 'notices':
      return ['notices'];
    case 'exams':
      return ['exams', 'results'];
    case 'schedule':
      return ['timetable'];
    case 'leave':
      return ['leave'];
  }
}

/** True if a TanStack query key such as ['inbox', 'list'] should be refreshed for this notification. */
export function shouldRefresh(queryKey: readonly unknown[], key: PushRouteKey | null): boolean {
  if (key === null) return false;
  const first = queryKey[0];
  return typeof first === 'string' && refreshScopes(key).includes(first);
}

export type PushStatus = 'on' | 'off' | 'busy' | 'denied' | 'unavailable' | 'setup' | 'failed';

export interface PushSnapshot {
  permission: PushPermission;
  registered: boolean;
  busy: boolean;
  error: 'setup' | 'failed' | null;
  /** The teacher switched alerts off on this phone. */
  optedOut: boolean;
}

/** One state for the Me-tab card. */
export function pushStatus(s: PushSnapshot): PushStatus {
  if (s.permission === 'unavailable') return 'unavailable';
  if (s.busy) return 'busy';
  if (s.error) return s.error;
  if (s.permission === 'denied') return 'denied';
  if (s.registered && !s.optedOut) return 'on';
  return 'off';
}

/** SecureStore key for "alerts switched off", one per teacher so a shared phone keeps each person's choice. */
export const optOutKey = (userId: number): string => `ift.push.off.${userId}`;

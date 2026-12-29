import {
  bindingNeedsReassign,
  buildDevicePayload,
  buildPresencePayload,
  isExpoPushToken,
  isPushRole,
  legacyPushPath,
  markAllRead,
  markRead,
  parseBinding,
  parseInbox,
  permissionFrom,
  pushAccentColor,
  PUSH_ROLES,
  registrationStatusLine,
  serializeBinding,
  shortPushError,
  shouldFallbackToLegacy,
  unreadCount,
} from '../rules';

const TOKEN = 'ExponentPushToken[abc123]';

describe('shared push rules', () => {
  it('covers every role that must register a device', () => {
    expect(PUSH_ROLES).toEqual([
      'admin',
      'office',
      'teacher',
      'parent',
      'driver',
      'bus_attendant',
      'support',
      'staff',
    ]);
    expect(isPushRole('bus_attendant')).toBe(true);
    expect(isPushRole('student')).toBe(false);
  });

  it('builds the devices payload and rejects bad tokens/platforms', () => {
    expect(buildDevicePayload(TOKEN, 'android', 'dev-1', 'Pixel 8', '1.0.0')).toEqual({
      token: TOKEN,
      platform: 'android',
      device_id: 'dev-1',
      device_name: 'Pixel 8',
      app_version: '1.0.0',
      app_build: null,
      push_status: 'granted',
      push_error: null,
      role: null,
    });
    expect(buildDevicePayload(TOKEN, 'ios', 'dev-1')).toMatchObject({
      device_name: null,
      app_version: null,
    });
    expect(buildDevicePayload('not-a-token', 'android', 'dev-1')).toBeNull();
    expect(buildDevicePayload(TOKEN, 'web', 'dev-1')).toBeNull();
    expect(buildDevicePayload(TOKEN, 'windows', 'dev-1')).toBeNull();
    expect(buildDevicePayload(TOKEN, 'ios', ' ')).toBeNull();
    expect(isExpoPushToken('ExpoPushToken[xyz]')).toBe(true);
    expect(isExpoPushToken('ExponentPushToken[]')).toBe(false);
  });

  it('permission: only a final no is denied', () => {
    expect(permissionFrom({ granted: true, canAskAgain: true, status: 'granted' })).toBe('granted');
    expect(permissionFrom({ granted: false, canAskAgain: false, status: 'denied' })).toBe('denied');
    expect(permissionFrom({ granted: false, canAskAgain: true, status: 'undetermined' })).toBe(
      'unknown',
    );
  });

  it('legacy fallback only when the devices endpoint is missing', () => {
    expect(shouldFallbackToLegacy(404)).toBe(true);
    expect(shouldFallbackToLegacy(405)).toBe(true);
    expect(shouldFallbackToLegacy(501)).toBe(true);
    expect(shouldFallbackToLegacy(401)).toBe(false);
    expect(shouldFallbackToLegacy(500)).toBe(false);
    expect(legacyPushPath('parent')).toBe('/parent/push-token');
    expect(legacyPushPath('driver')).toBe('/teacher/push-token');
    expect(legacyPushPath('admin')).toBe('/teacher/push-token');
  });

  it('presence payload has null token with status/error/build/role', () => {
    expect(
      buildPresencePayload('android', 'dev-1', 'Pixel 8', '1.0.0', {
        appBuild: '42',
        pushStatus: 'token_failed',
        pushError: 'No FCM in build',
        role: 'bus_attendant',
      }),
    ).toEqual({
      token: null,
      platform: 'android',
      device_id: 'dev-1',
      device_name: 'Pixel 8',
      app_version: '1.0.0',
      app_build: '42',
      push_status: 'token_failed',
      push_error: 'No FCM in build',
      role: 'bus_attendant',
    });
    // Presence works on web too (inbox device), token payloads do not.
    expect(buildPresencePayload('web', 'dev-1', null, null)?.token).toBeNull();
    expect(buildPresencePayload('android', ' ', null, null)).toBeNull();
  });

  it('status line: app connected with push on/off/unavailable + reason', () => {
    expect(
      registrationStatusLine({ presenceRegistered: true, registered: true, pushStatus: 'granted' })
        .title,
    ).toBe('App connected · Push on');
    const denied = registrationStatusLine({
      presenceRegistered: true,
      registered: false,
      pushStatus: 'denied',
    });
    expect(denied.title).toBe('App connected · Push off');
    expect(denied.detail).toContain('phone settings');
    const failed = registrationStatusLine({
      presenceRegistered: true,
      registered: false,
      pushStatus: 'token_failed',
    });
    expect(failed.title).toBe('App connected · Push unavailable');
    expect(failed.detail).toContain('Updates still show here');
    const offline = registrationStatusLine({
      presenceRegistered: false,
      registered: false,
      pushStatus: 'unavailable',
    });
    expect(offline.title).toBe('App not connected · Push unavailable');
    expect(offline.detail).toContain('Retry');
  });

  it('status line surfaces presence and inbox failures, never silent', () => {
    const presenceFailed = registrationStatusLine({
      presenceRegistered: false,
      registered: false,
      pushStatus: 'denied',
      presenceError: 'Could not register this phone with the school. Tap Retry.',
    });
    expect(presenceFailed.title).toBe('App not connected · Push off');
    expect(presenceFailed.detail).toContain('Could not register this phone');

    const inboxFailed = registrationStatusLine({
      presenceRegistered: true,
      registered: true,
      pushStatus: 'granted',
      inboxError: 'Check your connection and pull down to try again.',
    });
    expect(inboxFailed.title).toBe('App connected · Push on');
    expect(inboxFailed.detail).toContain('Some school updates could not load');
    expect(inboxFailed.detail).toContain('pull down');
  });

  it('status line shows the exact token error, not a generic line', () => {
    const exact =
      'ERR_NOTIFICATIONS_DEVICE_NOT_REGISTERED: Failed to get push token, ' +
      'SERVICE_NOT_AVAILABLE';
    const line = registrationStatusLine({
      presenceRegistered: true,
      registered: false,
      pushStatus: 'token_failed',
      pushError: exact,
    });
    expect(line.title).toBe('App connected · Push unavailable');
    expect(line.detail).toContain(exact);
    expect(line.detail).not.toContain('may be missing push setup');
    // Error code + message survive shortPushError; no stack, bounded length.
    const err = Object.assign(new Error('messaging failed'), { code: 'messaging/unknown' });
    expect(shortPushError(err)).toBe('messaging/unknown: messaging failed');
    expect(shortPushError('  a\n b  ')).toBe('a b');
    expect(shortPushError(null)).toBeNull();
  });

  it('presence-only binding (null token) round-trips for logout', () => {
    const binding = {
      userId: '7',
      schoolId: '3',
      role: 'parent' as const,
      token: null,
      deviceId: 'dev-1',
      pushStatus: 'denied' as const,
      pushError: 'Notifications are off',
    };
    expect(parseBinding(serializeBinding(binding))).toEqual(binding);
  });

  it('binding round-trips and detects login switch / other school', () => {
    const binding = {
      userId: '7',
      schoolId: '3',
      role: 'driver' as const,
      token: TOKEN,
      deviceId: 'dev-1',
    };
    expect(parseBinding(serializeBinding(binding))).toEqual(binding);
    expect(parseBinding('junk')).toBeNull();
    expect(parseBinding(null)).toBeNull();
    expect(bindingNeedsReassign(binding, { userId: '7', schoolId: '3' })).toBe(false);
    expect(bindingNeedsReassign(binding, { userId: '8', schoolId: '3' })).toBe(true);
    expect(bindingNeedsReassign(binding, { userId: '7', schoolId: '4' })).toBe(true);
    expect(bindingNeedsReassign(null, { userId: '8', schoolId: '3' })).toBe(false);
  });
});

describe('inbox parsing', () => {
  it('parses bare arrays and wrapped shapes', () => {
    const row = {
      id: 11,
      title: 'Holiday tomorrow',
      message: 'School closed',
      created_at: '2026-12-29T10:00:00Z',
      read_at: null,
    };
    for (const payload of [
      [row],
      { items: [row] },
      { rows: [row] },
      { notifications: [row] },
      { data: [row] },
      { data: { items: [row] } },
    ]) {
      const items = parseInbox(payload);
      expect(items).toHaveLength(1);
      expect(items[0]).toMatchObject({ id: '11', title: 'Holiday tomorrow', read: false });
    }
    expect(parseInbox(null)).toEqual([]);
    expect(parseInbox({ nope: true })).toEqual([]);
    expect(parseInbox([{ id: 1 }])).toEqual([]);
  });

  it('read flags, unread count and local marking', () => {
    const items = parseInbox([
      { id: 1, title: 'A', is_read: true },
      { id: 2, title: 'B', read_at: '2026-12-29T11:00:00Z' },
      { id: 3, title: 'C' },
    ]);
    expect(unreadCount(items)).toBe(1);
    expect(unreadCount(markRead(items, '3'))).toBe(0);
    expect(unreadCount(markAllRead(items))).toBe(0);
  });

  it('push accent follows school colour, coral fallback', () => {
    expect(pushAccentColor('#1a73e8')).toBe('#1A73E8');
    expect(pushAccentColor(null, '#0f766e')).toBe('#0F766E');
    expect(pushAccentColor('blue', '#fff', undefined)).toBe('#FF4F2E');
    expect(pushAccentColor()).toBe('#FF4F2E');
  });
});

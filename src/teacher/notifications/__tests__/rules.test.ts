import {
  buildRegisterPayload,
  isExpoPushToken,
  isPushRouteKey,
  optOutKey,
  parsePushData,
  permissionFrom,
  pushStatus,
  PUSH_ROUTES,
  refreshScopes,
  shouldRefresh,
  type PushSnapshot,
} from '../rules';

describe('parsePushData', () => {
  it('maps the five staff categories to screens (the backend sends type and route as the same key)', () => {
    expect(parsePushData({ type: 'messages', route: 'messages', studentId: 12 })).toEqual({ key: 'messages', href: '/teacher/(app)/(tabs)/messages', studentId: 12 });
    expect(parsePushData({ type: 'leave', route: 'leave' }).href).toBe(PUSH_ROUTES.leave);
    expect(parsePushData({ route: 'notices' }).href).toBe('/teacher/(app)/notifications');
    expect(parsePushData({ type: 'exams' }).href).toBe('/teacher/(app)/exams');
    expect(parsePushData({ route: 'schedule' }).href).toBe('/teacher/(app)/(tabs)/schedule');
  });

  it('never lets the payload name a screen directly', () => {
    expect(parsePushData({ route: '/teacher/(app)/settings' })).toEqual({ key: null, href: null, studentId: null });
    expect(parsePushData({ route: '../../etc', type: 'toString' }).href).toBeNull();
    expect(parsePushData({ route: 'constructor' }).key).toBeNull();
    expect(parsePushData({ route: '__proto__' }).key).toBeNull();
  });

  it('prefers route over type, and falls back to type', () => {
    expect(parsePushData({ route: 'exams', type: 'notices' }).key).toBe('exams');
    expect(parsePushData({ route: 'bogus', type: 'notices' }).key).toBe('notices');
  });

  it('reads studentId safely', () => {
    expect(parsePushData({ route: 'leave', studentId: '7' }).studentId).toBe(7);
    expect(parsePushData({ route: 'leave', studentId: -1 }).studentId).toBeNull();
    expect(parsePushData({ route: 'leave', studentId: 1.5 }).studentId).toBeNull();
    expect(parsePushData({ route: 'leave', studentId: 'x' }).studentId).toBeNull();
  });

  it('survives odd data', () => {
    for (const data of [null, undefined, 'x', 5, [], {}]) expect(parsePushData(data)).toEqual({ key: null, href: null, studentId: null });
  });

  it('knows the allowed keys', () => {
    expect(isPushRouteKey('messages')).toBe(true);
    expect(isPushRouteKey('hasOwnProperty')).toBe(false);
    expect(isPushRouteKey(3)).toBe(false);
  });
});

describe('permissionFrom', () => {
  it('maps the phone result to our states', () => {
    expect(permissionFrom({ granted: true, canAskAgain: true, status: 'granted' })).toBe('granted');
    expect(permissionFrom({ granted: false, canAskAgain: false, status: 'denied' })).toBe('denied');
    expect(permissionFrom({ granted: false, canAskAgain: true, status: 'denied' })).toBe('unknown');
    expect(permissionFrom({ granted: false, canAskAgain: true, status: 'undetermined' })).toBe('unknown');
  });
});

describe('register payload', () => {
  it('recognises Expo tokens', () => {
    expect(isExpoPushToken('ExponentPushToken[abc-123]')).toBe(true);
    expect(isExpoPushToken('ExpoPushToken[abc]')).toBe(true);
    expect(isExpoPushToken('ExponentPushToken[]')).toBe(false);
    expect(isExpoPushToken('fcm-token')).toBe(false);
    expect(isExpoPushToken(null)).toBe(false);
  });

  it('builds the POST /teacher/push-token body with no prefs', () => {
    expect(buildRegisterPayload('ExponentPushToken[abc]', 'android')).toEqual({ token: 'ExponentPushToken[abc]', platform: 'android' });
    expect(buildRegisterPayload('ExponentPushToken[abc]', 'ios')?.platform).toBe('ios');
  });

  it('refuses what the server would reject', () => {
    expect(buildRegisterPayload('nope', 'ios')).toBeNull();
    expect(buildRegisterPayload('ExponentPushToken[abc]', 'web')).toBeNull();
  });
});

describe('refresh scopes', () => {
  it('refreshes the inbox for messages', () => {
    expect(refreshScopes('messages')).toEqual(['inbox']);
    expect(shouldRefresh(['inbox', 'list'], 'messages')).toBe(true);
    expect(shouldRefresh(['inbox', 'thread', '4'], 'messages')).toBe(true);
    expect(shouldRefresh(['notices'], 'messages')).toBe(false);
  });

  it('refreshes notices and exams for their categories, nothing for an unknown one', () => {
    expect(shouldRefresh(['notices'], 'notices')).toBe(true);
    expect(shouldRefresh(['exams'], 'exams')).toBe(true);
    expect(PUSH_ROUTES.leave).toBe('/teacher/(app)/leave');
    expect(shouldRefresh(['leave'], 'leave')).toBe(true);
    expect(shouldRefresh(['timetable', 'periods'], 'schedule')).toBe(true);
    expect(shouldRefresh(['inbox'], null)).toBe(false);
    expect(shouldRefresh([], 'messages')).toBe(false);
  });
});

describe('pushStatus', () => {
  const base: PushSnapshot = { permission: 'unknown', registered: false, busy: false, error: null, optedOut: false };

  it('reports on only when the server has the token and the teacher has not switched off', () => {
    expect(pushStatus({ ...base, permission: 'granted', registered: true })).toBe('on');
    expect(pushStatus({ ...base, permission: 'granted', registered: true, optedOut: true })).toBe('off');
    expect(pushStatus(base)).toBe('off');
  });

  it('puts unavailable first, then busy, errors and denied', () => {
    expect(pushStatus({ ...base, permission: 'unavailable', busy: true, error: 'failed' })).toBe('unavailable');
    expect(pushStatus({ ...base, busy: true, error: 'failed' })).toBe('busy');
    expect(pushStatus({ ...base, error: 'setup' })).toBe('setup');
    expect(pushStatus({ ...base, error: 'failed' })).toBe('failed');
    expect(pushStatus({ ...base, permission: 'denied' })).toBe('denied');
  });
});

describe('optOutKey', () => {
  it('is per teacher and valid for SecureStore', () => {
    expect(optOutKey(7)).toBe('ift.push.off.7');
    expect(optOutKey(7)).toMatch(/^[A-Za-z0-9._-]+$/);
  });
});

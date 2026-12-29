/* eslint-disable import/first */
const mockRegisterDevice = jest.fn(async (..._args: unknown[]) => true);
const mockUnregisterDevice = jest.fn(async (..._args: unknown[]) => undefined);
jest.mock('../api', () => ({
  registerDevice: (...args: unknown[]) => mockRegisterDevice(...(args as [])),
  unregisterDevice: (...args: unknown[]) => mockUnregisterDevice(...(args as [])),
}));

const mockStorage = new Map<string, string>();
jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(async (key: string) => mockStorage.get(key) ?? null),
  setItemAsync: jest.fn(async (key: string, value: string) => {
    mockStorage.set(key, value);
  }),
  deleteItemAsync: jest.fn(async (key: string) => {
    mockStorage.delete(key);
  }),
}));

let mockPermission = { granted: true, canAskAgain: true, status: 'granted' };
let mockSupported = true;
const mockRequestPermissions = jest.fn(async () => mockPermission);
const mockGetToken = jest.fn(async () => ({ data: 'ExponentPushToken[abc123]' }));
const mockSetChannel = jest.fn(async (..._args: unknown[]) => undefined);
let mockBuildAccent: string | null = '#123456';
jest.mock('../native', () => ({
  pushSupported: () => mockSupported,
  easProjectId: () => 'project-123',
  deviceName: () => 'Pixel 8',
  appVersion: () => '1.0.0',
  appBuild: () => '42',
  schoolName: () => 'Delhi Model Public School',
  schoolAccent: () => mockBuildAccent,
  loadNotifications: () => ({
    setNotificationHandler: jest.fn(),
    setNotificationChannelAsync: (...args: unknown[]) => mockSetChannel(...args),
    getPermissionsAsync: jest.fn(async () => mockPermission),
    requestPermissionsAsync: mockRequestPermissions,
    getExpoPushTokenAsync: mockGetToken,
    AndroidImportance: { MAX: 5 },
    DEFAULT_ACTION_IDENTIFIER: 'default',
  }),
}));

import { useSharedPushStore } from '../push-store';
import {
  ensureAndroidNotificationChannel,
  registerPushForSession,
  retryRegistration,
  unregisterSharedPush,
} from '../service';
import { Platform } from 'react-native';

const driver = { userId: '7', schoolId: '3', role: 'driver' as const };

beforeEach(() => {
  mockStorage.clear();
  mockPermission = { granted: true, canAskAgain: true, status: 'granted' };
  mockSupported = true;
  mockRegisterDevice.mockClear();
  mockRegisterDevice.mockResolvedValue(true);
  mockUnregisterDevice.mockClear();
  mockRequestPermissions.mockClear();
  mockGetToken.mockClear();
  mockGetToken.mockResolvedValue({ data: 'ExponentPushToken[abc123]' });
  useSharedPushStore.getState().reset();
});

describe('registerPushForSession', () => {
  it('registers PRESENCE FIRST (null token), then again with the token', async () => {
    const result = await registerPushForSession(driver, { ask: true });
    expect(result).toBe('ok');
    expect(mockRegisterDevice).toHaveBeenCalledTimes(2);
    const [presence, presenceRole] = mockRegisterDevice.mock.calls[0] as unknown as [
      Record<string, unknown>,
      string,
    ];
    expect(presence).toMatchObject({
      token: null,
      push_status: 'unknown',
      device_name: 'Pixel 8',
      app_version: '1.0.0',
      app_build: '42',
      role: 'driver',
    });
    expect(presence.device_id).toBeTruthy();
    expect(presenceRole).toBe('driver');
    // Presence went out before any token attempt.
    expect(mockRegisterDevice.mock.invocationCallOrder[0]).toBeLessThan(
      mockGetToken.mock.invocationCallOrder[0] as number,
    );
    const [payload, role] = mockRegisterDevice.mock.calls[1] as unknown as [
      { token: string; platform: string; device_id: string; push_status: string },
      string,
    ];
    expect(payload.token).toBe('ExponentPushToken[abc123]');
    expect(payload.device_id).toBe(presence.device_id);
    expect(payload.push_status).toBe('granted');
    expect(role).toBe('driver');
    expect(useSharedPushStore.getState()).toMatchObject({
      registered: true,
      presenceRegistered: true,
      pushStatus: 'granted',
    });
    expect(mockStorage.get('if.push.binding')).toContain('"userId":"7"');
  });

  it('token failure (no FCM) still keeps presence + stores status/error', async () => {
    mockGetToken.mockRejectedValue(new Error('No FCM token available'));
    const result = await registerPushForSession(driver, { ask: true });
    expect(result).toBe('failed');
    // Presence first, then presence update with the failure reason.
    expect(mockRegisterDevice).toHaveBeenCalledTimes(2);
    expect(mockRegisterDevice.mock.calls[0]?.[0]).toMatchObject({ token: null });
    expect(mockRegisterDevice.mock.calls[1]?.[0]).toMatchObject({
      token: null,
      push_status: 'token_failed',
      push_error: 'No FCM token available',
    });
    expect(useSharedPushStore.getState()).toMatchObject({
      registered: false,
      presenceRegistered: true,
      pushStatus: 'token_failed',
      pushError: 'No FCM token available',
    });
    expect(mockStorage.get('if.push.status')).toContain('token_failed');
    expect(mockStorage.get('if.push.binding')).toContain('"token":null');

    // Retry re-runs presence+push and can now succeed.
    mockRegisterDevice.mockClear();
    mockGetToken.mockResolvedValue({ data: 'ExponentPushToken[abc123]' });
    await expect(retryRegistration(driver)).resolves.toBe('ok');
    expect(mockRegisterDevice.mock.calls[0]?.[0]).toMatchObject({ token: null });
    expect(useSharedPushStore.getState()).toMatchObject({
      registered: true,
      presenceRegistered: true,
      pushStatus: 'granted',
      pushError: null,
    });
  });

  it('asks permission once per user, then denied is a quiet state', async () => {
    mockPermission = { granted: false, canAskAgain: true, status: 'undetermined' };
    mockRequestPermissions.mockResolvedValue({
      granted: false,
      canAskAgain: false,
      status: 'denied',
    });
    const first = await registerPushForSession(driver, { ask: true });
    expect(first).toBe('denied');
    expect(mockRequestPermissions).toHaveBeenCalledTimes(1);
    expect(useSharedPushStore.getState()).toMatchObject({
      permission: 'denied',
      presenceRegistered: true,
      registered: false,
      pushStatus: 'denied',
    });
    // Presence registered even though permission was denied.
    expect(mockRegisterDevice).toHaveBeenCalled();
    expect(mockRegisterDevice.mock.calls[0]?.[0]).toMatchObject({ token: null });
    expect(mockGetToken).not.toHaveBeenCalled();

    // Next login: no nagging prompt again.
    mockPermission = { granted: false, canAskAgain: true, status: 'undetermined' };
    await registerPushForSession(driver, { ask: true });
    expect(mockRequestPermissions).toHaveBeenCalledTimes(1);
  });

  it('web/simulator/Expo Go: push unavailable but presence still registers', async () => {
    mockSupported = false;
    await expect(registerPushForSession(driver, { ask: true })).resolves.toBe('unavailable');
    expect(useSharedPushStore.getState()).toMatchObject({
      permission: 'unavailable',
      presenceRegistered: true,
      registered: false,
      pushStatus: 'unavailable',
    });
    expect(mockRegisterDevice.mock.calls[0]?.[0]).toMatchObject({
      token: null,
      push_status: 'unavailable',
    });
    expect(mockGetToken).not.toHaveBeenCalled();
  });

  it('login switch removes the old binding before registering the new user', async () => {
    await registerPushForSession(driver, { ask: true });
    mockRegisterDevice.mockClear();
    const parent = { userId: '9', schoolId: '3', role: 'parent' as const };
    await registerPushForSession(parent, { ask: true });
    expect(mockUnregisterDevice).toHaveBeenCalledWith(
      expect.objectContaining({ token: 'ExponentPushToken[abc123]', device_name: 'Pixel 8' }),
      'driver',
    );
    // Presence first for the new user, then token registration.
    expect(mockRegisterDevice).toHaveBeenCalledTimes(2);
    expect(mockRegisterDevice.mock.calls[0]?.[0]).toMatchObject({ token: null, role: 'parent' });
    expect(mockStorage.get('if.push.binding')).toContain('"userId":"9"');
  });

  it('presence failure is recorded in status state, not silent', async () => {
    mockRegisterDevice.mockResolvedValue(false);
    const result = await registerPushForSession(driver, { ask: true });
    expect(result).toBe('failed');
    expect(useSharedPushStore.getState()).toMatchObject({
      presenceRegistered: false,
      registered: false,
      error: 'failed',
    });
    expect(useSharedPushStore.getState().presenceError).toContain('tap Retry');

    // A later successful registration clears the presence error.
    mockRegisterDevice.mockResolvedValue(true);
    await expect(retryRegistration(driver)).resolves.toBe('ok');
    expect(useSharedPushStore.getState()).toMatchObject({
      presenceRegistered: true,
      presenceError: null,
      error: null,
    });
  });

  it('presence failure with push denied is still a failed state', async () => {
    mockRegisterDevice.mockResolvedValue(false);
    mockPermission = { granted: false, canAskAgain: false, status: 'denied' };
    const result = await registerPushForSession(driver, { ask: true });
    expect(result).toBe('denied');
    expect(useSharedPushStore.getState()).toMatchObject({
      presenceRegistered: false,
      pushStatus: 'denied',
      error: 'failed',
    });
    expect(useSharedPushStore.getState().presenceError).toContain('tap Retry');
  });

  it('teacher opt-out stops push but presence still registers', async () => {
    mockStorage.set('ift.push.off.7', '1');
    const result = await registerPushForSession(
      { userId: '7', schoolId: '3', role: 'teacher' },
      { ask: true },
    );
    expect(result).toBe('opted-out');
    expect(mockRegisterDevice.mock.calls[0]?.[0]).toMatchObject({ token: null });
    expect(useSharedPushStore.getState()).toMatchObject({
      presenceRegistered: true,
      registered: false,
      pushStatus: 'opted_out',
    });
    expect(mockGetToken).not.toHaveBeenCalled();
  });
});

describe('unregisterSharedPush (logout, every role)', () => {
  it('removes the saved binding and clears state, keeps device id', async () => {
    await registerPushForSession(driver, { ask: true });
    const deviceId = mockStorage.get('if.push.deviceId');
    await unregisterSharedPush();
    expect(mockUnregisterDevice).toHaveBeenCalledWith(
      expect.objectContaining({
        token: 'ExponentPushToken[abc123]',
        device_id: deviceId,
        device_name: 'Pixel 8',
        app_version: '1.0.0',
      }),
      'driver',
    );
    expect(mockStorage.get('if.push.binding')).toBeUndefined();
    expect(mockStorage.get('if.push.deviceId')).toBe(deviceId);
    expect(useSharedPushStore.getState().registered).toBe(false);
  });

  it('logout deactivates a presence-only device (null token)', async () => {
    mockGetToken.mockRejectedValue(new Error('No FCM token available'));
    await registerPushForSession(driver, { ask: true });
    mockUnregisterDevice.mockClear();
    await unregisterSharedPush();
    expect(mockUnregisterDevice).toHaveBeenCalledWith(
      expect.objectContaining({ token: null, push_status: 'token_failed' }),
      'driver',
    );
    expect(mockStorage.get('if.push.binding')).toBeUndefined();
    expect(mockStorage.get('if.push.status')).toBeUndefined();
    expect(useSharedPushStore.getState().presenceRegistered).toBe(false);
  });
});

describe('ensureAndroidNotificationChannel colour', () => {
  it('channel light colour follows live school colour, build accent, then coral', async () => {
    const original = Platform.OS;
    Object.defineProperty(Platform, 'OS', { value: 'android', configurable: true });
    try {
      // Before login: this build's school accent.
      await ensureAndroidNotificationChannel();
      expect(mockSetChannel).toHaveBeenLastCalledWith(
        'default',
        expect.objectContaining({ enableLights: true, lightColor: '#123456' }),
      );
      // Signed in: live brand_color wins and re-sets the channel.
      await ensureAndroidNotificationChannel('#1a73e8');
      expect(mockSetChannel).toHaveBeenLastCalledWith(
        'default',
        expect.objectContaining({ lightColor: '#1A73E8' }),
      );
      // Same colour again: no redundant channel write.
      const calls = mockSetChannel.mock.calls.length;
      await ensureAndroidNotificationChannel('#1A73E8');
      expect(mockSetChannel.mock.calls.length).toBe(calls);
      // Caller with no colour must not downgrade the live colour.
      await ensureAndroidNotificationChannel();
      expect(mockSetChannel.mock.calls.length).toBe(calls);
      // Invalid live colour + no build accent: coral fallback.
      mockBuildAccent = null;
      await ensureAndroidNotificationChannel('not-a-colour');
      expect(mockSetChannel).toHaveBeenLastCalledWith(
        'default',
        expect.objectContaining({ lightColor: '#FF4F2E' }),
      );
    } finally {
      Object.defineProperty(Platform, 'OS', { value: original, configurable: true });
      mockBuildAccent = '#123456';
    }
  });
});

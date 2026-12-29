/* eslint-disable import/first */
const mockRegisterDevice = jest.fn(async () => true);
const mockUnregisterDevice = jest.fn(async () => undefined);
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
jest.mock('../native', () => ({
  pushSupported: () => mockSupported,
  easProjectId: () => 'project-123',
  deviceName: () => 'Pixel 8',
  appVersion: () => '1.0.0',
  loadNotifications: () => ({
    setNotificationHandler: jest.fn(),
    setNotificationChannelAsync: jest.fn(async () => undefined),
    getPermissionsAsync: jest.fn(async () => mockPermission),
    requestPermissionsAsync: mockRequestPermissions,
    getExpoPushTokenAsync: jest.fn(async () => ({ data: 'ExponentPushToken[abc123]' })),
    AndroidImportance: { MAX: 5 },
    DEFAULT_ACTION_IDENTIFIER: 'default',
  }),
}));

import { useSharedPushStore } from '../push-store';
import { registerPushForSession, unregisterSharedPush } from '../service';

const driver = { userId: '7', schoolId: '3', role: 'driver' as const };

beforeEach(() => {
  mockStorage.clear();
  mockPermission = { granted: true, canAskAgain: true, status: 'granted' };
  mockSupported = true;
  mockRegisterDevice.mockClear();
  mockRegisterDevice.mockResolvedValue(true);
  mockUnregisterDevice.mockClear();
  mockRequestPermissions.mockClear();
  useSharedPushStore.getState().reset();
});

describe('registerPushForSession', () => {
  it('registers admin/driver/etc with token+platform+device_id and saves binding', async () => {
    const result = await registerPushForSession(driver, { ask: true });
    expect(result).toBe('ok');
    expect(mockRegisterDevice).toHaveBeenCalledTimes(1);
    const [payload, role] = mockRegisterDevice.mock.calls[0] as unknown as [
      { token: string; platform: string; device_id: string; device_name: string; app_version: string },
      string,
    ];
    expect(payload.token).toBe('ExponentPushToken[abc123]');
    expect(payload.device_id).toBeTruthy();
    expect(payload).toMatchObject({ device_name: 'Pixel 8', app_version: '1.0.0' });
    expect(role).toBe('driver');
    expect(useSharedPushStore.getState().registered).toBe(true);
    expect(mockStorage.get('if.push.binding')).toContain('"userId":"7"');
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
    expect(useSharedPushStore.getState().permission).toBe('denied');
    expect(mockRegisterDevice).not.toHaveBeenCalled();

    // Next login: no nagging prompt again.
    mockPermission = { granted: false, canAskAgain: true, status: 'undetermined' };
    await registerPushForSession(driver, { ask: true });
    expect(mockRequestPermissions).toHaveBeenCalledTimes(1);
  });

  it('web/simulator/Expo Go is unavailable, never throws', async () => {
    mockSupported = false;
    await expect(registerPushForSession(driver, { ask: true })).resolves.toBe('unavailable');
    expect(useSharedPushStore.getState().permission).toBe('unavailable');
    expect(mockRegisterDevice).not.toHaveBeenCalled();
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
    expect(mockRegisterDevice).toHaveBeenCalledTimes(1);
    expect(mockStorage.get('if.push.binding')).toContain('"userId":"9"');
  });

  it('teacher opt-out is respected', async () => {
    mockStorage.set('ift.push.off.7', '1');
    const result = await registerPushForSession(
      { userId: '7', schoolId: '3', role: 'teacher' },
      { ask: true },
    );
    expect(result).toBe('opted-out');
    expect(mockRegisterDevice).not.toHaveBeenCalled();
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
});

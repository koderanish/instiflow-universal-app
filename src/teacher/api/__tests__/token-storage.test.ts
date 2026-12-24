import * as SecureStore from 'expo-secure-store';

import { SECURE_STORE_KEYS } from '@teacher/constants/storage-keys';
import { secureTokenStorage } from '../token-storage';

const store = jest.mocked(SecureStore);
const pair = { token: 'access-1', refreshToken: 'refresh-1' };

describe('secureTokenStorage (native)', () => {
  it('writes both tokens under their keys with the device-only keychain option', async () => {
    await secureTokenStorage.storeTokens(pair);
    const options = { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY };
    expect(store.setItemAsync).toHaveBeenCalledWith(SECURE_STORE_KEYS.accessToken, 'access-1', options);
    expect(store.setItemAsync).toHaveBeenCalledWith(SECURE_STORE_KEYS.refreshToken, 'refresh-1', options);
  });

  it('reads each token from its own key', async () => {
    store.getItemAsync.mockImplementation(async (key: string) => `value-of-${key}`);
    await expect(secureTokenStorage.getAccessToken()).resolves.toBe(`value-of-${SECURE_STORE_KEYS.accessToken}`);
    await expect(secureTokenStorage.getRefreshToken()).resolves.toBe(`value-of-${SECURE_STORE_KEYS.refreshToken}`);
    store.getItemAsync.mockImplementation(async () => null);
  });

  it('returns null when nothing is stored', async () => {
    await expect(secureTokenStorage.getAccessToken()).resolves.toBeNull();
  });

  it('clears both tokens and swallows keychain delete failures', async () => {
    store.deleteItemAsync.mockRejectedValueOnce(new Error('keychain locked'));
    await expect(secureTokenStorage.clearTokens()).resolves.toBeUndefined();
    expect(store.deleteItemAsync).toHaveBeenCalledTimes(2);
    expect(store.deleteItemAsync.mock.calls.map((call) => call[0])).toEqual([
      SECURE_STORE_KEYS.accessToken,
      SECURE_STORE_KEYS.refreshToken,
    ]);
  });
});

describe('secureTokenStorage (web)', () => {
  const globals = globalThis as unknown as { window?: unknown };
  const originalWindow = globals.window;

  afterEach(() => {
    globals.window = originalWindow;
    jest.dontMock('react-native');
    jest.resetModules();
  });

  function loadWeb() {
    const data = new Map<string, string>();
    globals.window = {
      sessionStorage: {
        getItem: (key: string) => data.get(key) ?? null,
        setItem: (key: string, value: string) => {
          data.set(key, value);
        },
        removeItem: (key: string) => {
          data.delete(key);
        },
      },
    };
    jest.resetModules();
    jest.doMock('react-native', () => ({ Platform: { OS: 'web' } }));
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { secureTokenStorage: web } = require('../token-storage') as typeof import('../token-storage');
    return { web, data };
  }

  it('round-trips through sessionStorage', async () => {
    const { web, data } = loadWeb();
    await web.storeTokens(pair);
    expect(data.get(SECURE_STORE_KEYS.accessToken)).toBe('access-1');
    await expect(web.getRefreshToken()).resolves.toBe('refresh-1');
    await web.clearTokens();
    await expect(web.getAccessToken()).resolves.toBeNull();
  });
});

import * as SecureStore from 'expo-secure-store';

import { ApiError } from '@teacher/api/client';
import { authApi as teacherAuthApi } from '@teacher/api/services';
import { secureTokenStorage } from '@teacher/api/token-storage';
import type { AuthUser } from '@teacher/types/auth';

import { SHARED_STORAGE_KEYS } from '../../constants/storage-keys';
import { useAuthStore } from '../auth-store';

const TEACHER_USER: AuthUser = {
  id: 7,
  email: 'meera.sharma@dmps.edu.in',
  full_name: 'Meera Sharma',
  phone: null,
  roles: ['teacher'],
  institution_id: 1,
  institution: null,
  employee: null,
  teacher: null,
};

describe('WHITE-BOX SECURITY: useAuthStore session & revocation boundaries', () => {
  const storeMap = new Map<string, string>();

  beforeEach(() => {
    jest.clearAllMocks();
    storeMap.clear();

    jest
      .spyOn(SecureStore, 'getItemAsync')
      .mockImplementation(async (key) => storeMap.get(key) ?? null);
    jest.spyOn(SecureStore, 'setItemAsync').mockImplementation(async (key, val) => {
      storeMap.set(key, val);
    });
    jest.spyOn(SecureStore, 'deleteItemAsync').mockImplementation(async (key) => {
      storeMap.delete(key);
    });
    jest.spyOn(secureTokenStorage, 'getAccessToken').mockResolvedValue('valid-access-token');
    jest.spyOn(secureTokenStorage, 'clearTokens').mockResolvedValue(undefined);

    useAuthStore.setState({
      status: 'idle',
      user: null,
      activeRole: null,
      loginError: null,
    });
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('[FIXED #29] restoreSession signs out and wipes session when /auth/me returns 403 Forbidden', async () => {
    storeMap.set(SHARED_STORAGE_KEYS.user, JSON.stringify(TEACHER_USER));
    storeMap.set(SHARED_STORAGE_KEYS.activeRole, 'teacher');

    jest
      .spyOn(teacherAuthApi, 'me')
      .mockRejectedValueOnce(new ApiError(403, 'Account suspended', { code: 'forbidden' }));

    await useAuthStore.getState().restoreSession();

    expect(useAuthStore.getState().status).toBe('unauthenticated');
    expect(useAuthStore.getState().user).toBeNull();
    expect(useAuthStore.getState().activeRole).toBeNull();
  });

  it('[FIXED #30] persistUser and persistActiveRole pass WHEN_UNLOCKED_THIS_DEVICE_ONLY to SecureStore', async () => {
    storeMap.set(SHARED_STORAGE_KEYS.user, JSON.stringify(TEACHER_USER));
    storeMap.set(SHARED_STORAGE_KEYS.activeRole, 'teacher');

    jest.spyOn(teacherAuthApi, 'me').mockResolvedValueOnce(TEACHER_USER);
    const setSpy = jest.spyOn(SecureStore, 'setItemAsync');

    await useAuthStore.getState().restoreSession();

    const userCall = setSpy.mock.calls.find(([key]) => key === SHARED_STORAGE_KEYS.user);
    const roleCall = setSpy.mock.calls.find(([key]) => key === SHARED_STORAGE_KEYS.activeRole);
    expect(userCall?.[2]).toEqual({
      keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
    });
    expect(roleCall?.[2]).toEqual({
      keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
    });
  });

  it('rejects tampered/corrupted persisted user with empty roles during restoreSession', async () => {
    storeMap.set(SHARED_STORAGE_KEYS.user, JSON.stringify({ ...TEACHER_USER, roles: [] }));
    await useAuthStore.getState().restoreSession();

    expect(useAuthStore.getState().status).toBe('unauthenticated');
    expect(useAuthStore.getState().user).toBeNull();
  });
});

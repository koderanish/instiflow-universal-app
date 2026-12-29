/* eslint-disable @typescript-eslint/no-require-imports, import/first */
import { ApiError } from '@teacher/api/client';
import {
  hasSeenLegend,
  markLegendSeen,
  recallClass,
  rememberClass,
} from '@teacher/features/attendance/saved';
import { recallMarksChoice, rememberMarksChoice } from '@teacher/features/marks/choice';
import { queryClient } from '@teacher/lib/query-client';
import { useAuthStore } from '../auth-store';
import type { AuthUser, LoginResponse } from '@teacher/types/auth';

const teacherUser: AuthUser = {
  id: 7,
  email: 'teacher@school.test',
  full_name: 'Anita Desai',
  phone: null,
  roles: ['teacher'],
  institution_id: 1,
  institution: {
    id: 1,
    name: 'InstiFlow School',
    code: 'IFS',
    email: null,
    phone: null,
    logo_url: null,
    website: null,
    status: 'active',
    address_line1: null,
    address_line2: null,
    city: null,
    state: null,
    country: null,
    pincode: null,
  },
  employee: null,
  teacher: { id: 3, employee_code: 'T-003', status: 'active' },
};

const loginResponse: LoginResponse = {
  user: teacherUser,
  token: 'jwt-token',
  refreshToken: 'refresh-token',
};

jest.mock('@teacher/api/services', () => {
  const authApiMock = {
    login: jest.fn(),
    logout: jest.fn(async () => undefined),
    me: jest.fn(),
    refresh: jest.fn(),
  };
  return {
    apiClient: { setSessionExpiredHandler: jest.fn() },
    authApi: authApiMock,
  };
});

import { authApi } from '@teacher/api/services';

// Resolve the mocked module AFTER the factory is registered, then alias it.
const authApiMock = authApi as unknown as {
  login: jest.Mock;
  logout: jest.Mock;
  me: jest.Mock;
  refresh: jest.Mock;
};

describe('auth store', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    require('expo-secure-store').getItemAsync.mockImplementation(async () => null);
    useAuthStore.setState({
      status: 'unauthenticated',
      user: null,
      loginError: null,
    });
  });

  it('stores tokens and user on successful teacher login', async () => {
    authApiMock.login.mockResolvedValueOnce(loginResponse);

    await useAuthStore.getState().login({ email: 'teacher@school.test', password: 'pw' });

    const state = useAuthStore.getState();
    expect(state.status).toBe('authenticated');
    expect(state.user?.id).toBe(7);
    // White-label: login always carries the compiled school code.
    expect(authApiMock.login).toHaveBeenCalledWith(
      expect.objectContaining({ email: 'teacher@school.test', schoolCode: 'DMPS' }),
    );

    const SecureStore = require('expo-secure-store');
    const setCalls = (SecureStore.setItemAsync as jest.Mock).mock.calls;
    const keys = setCalls.map((call: unknown[]) => call[0]);
    expect(keys).toEqual(expect.arrayContaining(['if.accessToken', 'if.refreshToken', 'if.user']));
  });

  it('rejects accounts with no app role and does not persist the session', async () => {
    authApiMock.login.mockResolvedValueOnce({
      ...loginResponse,
      user: { ...teacherUser, roles: ['student'] },
    });

    await expect(
      useAuthStore.getState().login({ email: 'admin@school.test', password: 'pw' }),
    ).rejects.toThrow('does not have access to the school app');

    const state = useAuthStore.getState();
    expect(state.status).toBe('unauthenticated');
    expect(state.loginError).toContain('does not have access to the school app');
    expect(require('expo-secure-store').setItemAsync).not.toHaveBeenCalled();
  });

  it('translates invalid credentials into a friendly message', async () => {
    authApiMock.login.mockRejectedValueOnce(new ApiError(401, 'Invalid credentials'));

    await expect(
      useAuthStore.getState().login({ email: 'teacher@school.test', password: 'wrong' }),
    ).rejects.toThrow('Incorrect email or password');

    expect(useAuthStore.getState().status).toBe('unauthenticated');
  });

  it('explains a 409 as not registered with this school (no code field to fill)', async () => {
    authApiMock.login.mockRejectedValueOnce(
      new ApiError(409, 'Multiple accounts', { requiresInstitution: true }),
    );

    await expect(
      useAuthStore.getState().login({ email: 'common@school.test', password: 'pw' }),
    ).rejects.toThrow('not registered with this school');
  });

  it('logs out by revoking the server session and clearing state', async () => {
    useAuthStore.setState({ status: 'authenticated', user: teacherUser });

    await useAuthStore.getState().logout();

    expect(authApiMock.logout).toHaveBeenCalledTimes(1);
    const state = useAuthStore.getState();
    expect(state.status).toBe('unauthenticated');
    expect(state.user).toBeNull();
    expect(require('expo-secure-store').deleteItemAsync).toHaveBeenCalledWith('if.user');
  });

  it('handleSessionExpired forces an unauthenticated state', () => {
    useAuthStore.setState({ status: 'authenticated', user: teacherUser });

    useAuthStore.getState().handleSessionExpired();

    expect(useAuthStore.getState().status).toBe('unauthenticated');
    expect(useAuthStore.getState().user).toBeNull();
  });

  it('restoreSession falls back to unauthenticated without stored credentials', async () => {
    // jest.setup mocks getItemAsync to resolve null
    await useAuthStore.getState().restoreSession();
    expect(useAuthStore.getState().status).toBe('unauthenticated');
  });

  it('restores a persisted session whose API ids are BIGINT strings', async () => {
    const SecureStore = require('expo-secure-store');
    const persisted = { ...teacherUser, id: '7', institution_id: '1' };
    SecureStore.getItemAsync.mockImplementation(async (key: string) => {
      if (key === 'if.accessToken') return 'jwt-token';
      if (key === 'if.user') return JSON.stringify(persisted);
      if (key === 'if.activeRole') return 'teacher';
      return null;
    });
    authApiMock.me.mockResolvedValueOnce(undefined);

    await useAuthStore.getState().restoreSession();

    const state = useAuthStore.getState();
    expect(state.status).toBe('authenticated');
    expect(state.user?.email).toBe('teacher@school.test');
    expect(state.activeRole).toBe('teacher');
  });

  it('leaves activeRole empty for a multi-role account so it must pick one', async () => {
    const SecureStore = require('expo-secure-store');
    const persisted = { ...teacherUser, roles: ['teacher', 'parent', 'driver'] };
    SecureStore.getItemAsync.mockImplementation(async (key: string) => {
      if (key === 'if.accessToken') return 'jwt-token';
      if (key === 'if.user') return JSON.stringify(persisted);
      return null;
    });
    authApiMock.me.mockResolvedValueOnce(undefined);

    await useAuthStore.getState().restoreSession();

    expect(useAuthStore.getState().status).toBe('authenticated');
    expect(useAuthStore.getState().activeRole).toBeNull();

    useAuthStore.getState().selectRole('parent');
    expect(useAuthStore.getState().activeRole).toBe('parent');

    useAuthStore.getState().selectRole('teacher');
    expect(useAuthStore.getState().activeRole).toBe('teacher');
  });

  it('never selects a role the account does not have', () => {
    useAuthStore.setState({ status: 'authenticated', user: teacherUser, activeRole: 'teacher' });

    useAuthStore.getState().selectRole('parent');

    expect(useAuthStore.getState().activeRole).toBe('teacher');
  });
  describe('clearing the previous teacher', () => {
    const seed = () => {
      queryClient.setQueryData(['classes'], [{ id: 1 }]);
      rememberClass(9);
      markLegendSeen();
      rememberMarksChoice({ examId: 4, classId: 9 });
    };
    const expectEmpty = () => {
      expect(queryClient.getQueryData(['classes'])).toBeUndefined();
      expect(recallClass()).toBeNull();
      expect(hasSeenLegend()).toBe(false);
      expect(recallMarksChoice()).toEqual({ examId: null, classId: null });
    };
    const expectTokensDeleted = () => {
      const deleted = (require('expo-secure-store').deleteItemAsync as jest.Mock).mock.calls.map(
        (call: unknown[]) => call[0],
      );
      expect(deleted).toEqual(
        expect.arrayContaining(['if.accessToken', 'if.refreshToken', 'if.user']),
      );
    };

    it('logout clears tokens, the persisted user, the query cache and the recall maps', async () => {
      seed();
      useAuthStore.setState({ status: 'authenticated', user: teacherUser });

      await useAuthStore.getState().logout();

      expectTokensDeleted();
      expectEmpty();
    });

    it('logout still clears everything when the server call fails', async () => {
      seed();
      authApiMock.logout.mockRejectedValueOnce(new Error('offline'));
      useAuthStore.setState({ status: 'authenticated', user: teacherUser });

      await useAuthStore.getState().logout();

      expectTokensDeleted();
      expectEmpty();
    });

    it('session expiry clears tokens, the persisted user, the query cache and the recall maps', async () => {
      seed();
      useAuthStore.setState({ status: 'authenticated', user: teacherUser });

      useAuthStore.getState().handleSessionExpired();
      await new Promise<void>((resolve) => setImmediate(() => resolve()));

      expect(useAuthStore.getState().status).toBe('unauthenticated');
      expectTokensDeleted();
      expectEmpty();
    });

    it('login drops the cache of whoever used the phone before', async () => {
      seed();
      authApiMock.login.mockResolvedValueOnce(loginResponse);

      await useAuthStore.getState().login({ email: 'teacher@school.test', password: 'pw' });

      expectEmpty();
    });
  });
});

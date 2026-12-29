import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import { create } from 'zustand';

import { apiClient as parentClient } from '@parent/api/services';
import { queryClient as parentQueryClient } from '@parent/providers/query-provider';
import { apiClient as staffClient } from '@staff/api/services';
import { queryClient as staffQueryClient } from '@staff/lib/query-client';
import { apiClient as teacherClient, authApi as teacherAuthApi } from '@teacher/api/services';
import { secureTokenStorage } from '@teacher/api/token-storage';
import { useAttendanceQueueStore } from '@teacher/features/attendance/offline-queue';
import { clearSavedAttendance } from '@teacher/features/attendance/saved';
import { clearMarksChoice } from '@teacher/features/marks/choice';
import { currentT } from '@teacher/i18n';
import { queryClient as teacherQueryClient } from '@teacher/lib/query-client';
import type { AuthUser, LoginCredentials, LoginResponse } from '@teacher/types/auth';

import { getAvailableRoles, isAppRole, type AppRole } from '../auth/roles';
import {
  signingOutBrandFor,
  SIGNING_OUT_HOLD_MS,
  SIGNING_OUT_MIN_MS,
  type SigningOutBrand,
} from '../auth/signing-out';
import { SHARED_STORAGE_KEYS } from '../constants/storage-keys';

export type AuthStatus = 'idle' | 'restoring' | 'authenticated' | 'unauthenticated';

interface AuthState {
  status: AuthStatus;
  user: AuthUser | null;
  /** Which experience the signed-in account is using. Null means the account has several roles and must choose. */
  activeRole: AppRole | null;
  loginError: string | null;
  requiresSchoolCode: boolean;
  /** True from the first logout tap until the login screen is underneath. */
  signingOut: boolean;
  /** School brand snapshotted before the session clears, for the overlay. */
  signingOutBrand: SigningOutBrand | null;

  restoreSession: () => Promise<void>;
  login: (credentials: LoginCredentials) => Promise<void>;
  logout: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  handleSessionExpired: () => void;
  clearLoginError: () => void;
  selectRole: (role: AppRole) => void;
}

function getWebSessionStorage(): Storage | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
}

const isWeb = Platform.OS === 'web';
const SECURE_STORE_OPTIONS: SecureStore.SecureStoreOptions = {
  keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
};

async function persistUser(user: AuthUser): Promise<void> {
  const raw = JSON.stringify(user);
  if (isWeb) {
    getWebSessionStorage()?.setItem(SHARED_STORAGE_KEYS.user, raw);
    return;
  }
  await SecureStore.setItemAsync(SHARED_STORAGE_KEYS.user, raw, SECURE_STORE_OPTIONS);
}

async function clearPersistedUser(): Promise<void> {
  if (isWeb) {
    getWebSessionStorage()?.removeItem(SHARED_STORAGE_KEYS.user);
    return;
  }
  await SecureStore.deleteItemAsync(SHARED_STORAGE_KEYS.user).catch(() => undefined);
}

async function readPersistedUser(): Promise<AuthUser | null> {
  try {
    const raw = isWeb
      ? (getWebSessionStorage()?.getItem(SHARED_STORAGE_KEYS.user) ?? null)
      : await SecureStore.getItemAsync(SHARED_STORAGE_KEYS.user);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (parsed !== null && typeof parsed === 'object') {
      const candidate = parsed as Partial<Record<keyof AuthUser, unknown>>;
      // Postgres BIGINTs arrive as strings from the API (id: "7"); accept both shapes.
      const validId =
        typeof candidate.id === 'number' ||
        (typeof candidate.id === 'string' && /^\d+$/.test(candidate.id));
      if (validId && typeof candidate.email === 'string' && Array.isArray(candidate.roles)) {
        return parsed as AuthUser;
      }
    }
    return null;
  } catch {
    return null;
  }
}

async function persistActiveRole(role: AppRole): Promise<void> {
  if (isWeb) {
    getWebSessionStorage()?.setItem(SHARED_STORAGE_KEYS.activeRole, role);
    return;
  }
  await SecureStore.setItemAsync(SHARED_STORAGE_KEYS.activeRole, role, SECURE_STORE_OPTIONS).catch(
    () => undefined,
  );
}

async function clearPersistedActiveRole(): Promise<void> {
  if (isWeb) {
    getWebSessionStorage()?.removeItem(SHARED_STORAGE_KEYS.activeRole);
    return;
  }
  await SecureStore.deleteItemAsync(SHARED_STORAGE_KEYS.activeRole).catch(() => undefined);
}

async function readPersistedActiveRole(): Promise<AppRole | null> {
  try {
    const raw = isWeb
      ? (getWebSessionStorage()?.getItem(SHARED_STORAGE_KEYS.activeRole) ?? null)
      : await SecureStore.getItemAsync(SHARED_STORAGE_KEYS.activeRole);
    return isAppRole(raw) ? raw : null;
  } catch {
    return null;
  }
}

/** Drops every role's cached server data and in-memory UI memory after a session ends. */
function clearRoleCaches(): void {
  teacherQueryClient.clear();
  parentQueryClient.clear();
  staffQueryClient.clear();
  clearSavedAttendance();
  clearMarksChoice();
  // Stored queue items stay for their owner; in-memory state must not leak
  // into the next login on a shared phone.
  useAttendanceQueueStore.getState().resetSession();
}

async function wipeLocalSession(): Promise<void> {
  await secureTokenStorage.clearTokens().catch(() => undefined);
  await Promise.all([clearPersistedUser(), clearPersistedActiveRole()]);
  clearRoleCaches();
}

type ErrorShape = {
  status?: number;
  requiresInstitution?: boolean;
  isNetworkError?: boolean;
  isTimeout?: boolean;
};

function asErrorShape(error: unknown): ErrorShape {
  return typeof error === 'object' && error !== null ? (error as ErrorShape) : {};
}

function messageForLoginError(error: unknown): { message: string; requiresSchoolCode: boolean } {
  const t = currentT();
  const shape = asErrorShape(error);
  if (shape.requiresInstitution || shape.status === 409) {
    return { message: t('auth.error.multipleSchools'), requiresSchoolCode: true };
  }
  if (shape.status === 401) {
    return { message: t('auth.error.badCredentials'), requiresSchoolCode: false };
  }
  if (shape.isNetworkError || shape.isTimeout || shape.status === 0) {
    return { message: t('auth.error.network'), requiresSchoolCode: false };
  }
  return { message: t('auth.error.generic'), requiresSchoolCode: false };
}

function roleForUserOrNull(user: AuthUser, current: AppRole | null): AppRole | null {
  const available = getAvailableRoles(user);
  if (current && available.includes(current)) return current;
  return available.length === 1 ? (available[0] ?? null) : null;
}

export const useAuthStore = create<AuthState>((set, get) => ({
  status: 'idle',
  user: null,
  activeRole: null,
  loginError: null,
  requiresSchoolCode: false,
  signingOut: false,
  signingOutBrand: null,

  restoreSession: async () => {
    if (get().status === 'restoring') return;
    set({ status: 'restoring' });

    const [hasAccessToken, persistedUser, persistedRole] = await Promise.all([
      secureTokenStorage.getAccessToken(),
      readPersistedUser(),
      readPersistedActiveRole(),
    ]);

    if (!hasAccessToken || !persistedUser || getAvailableRoles(persistedUser).length === 0) {
      await Promise.all([clearPersistedUser(), clearPersistedActiveRole()]);
      set({ status: 'unauthenticated', user: null, activeRole: null });
      return;
    }

    set({
      status: 'authenticated',
      user: persistedUser,
      activeRole: roleForUserOrNull(persistedUser, persistedRole),
    });

    // Background revalidation. Transient network failures keep the persisted session in place.
    try {
      const user = await teacherAuthApi.me();
      if (user === undefined) return;
      const available = getAvailableRoles(user);
      if (available.length === 0) {
        await get().logout();
        return;
      }
      const activeRole = roleForUserOrNull(user, get().activeRole);
      set({ user, activeRole });
      await persistUser(user);
      if (activeRole) await persistActiveRole(activeRole);
      else await clearPersistedActiveRole();
    } catch (error) {
      const status = asErrorShape(error).status;
      if (status === 401 || status === 403) {
        await wipeLocalSession();
        set({ status: 'unauthenticated', user: null, activeRole: null });
      }
      // Keep the persisted session on transient connectivity/5xx issues.
    }
  },

  login: async (credentials) => {
    set({ loginError: null, requiresSchoolCode: false });
    clearRoleCaches();

    let response: LoginResponse;
    try {
      response = await teacherAuthApi.login({
        email: credentials.email.trim(),
        password: credentials.password,
        ...(credentials.schoolCode?.trim() ? { schoolCode: credentials.schoolCode.trim() } : {}),
      });
    } catch (error) {
      if (__DEV__) console.log('[login] failed:', error);
      const { message, requiresSchoolCode } = messageForLoginError(error);
      set({ loginError: message, requiresSchoolCode });
      throw new Error(message);
    }

    const { user, token, refreshToken } = response;
    const available = getAvailableRoles(user);
    if (available.length === 0) {
      const message =
        'This account does not have access to the school app. Please contact the school office.';
      set({ loginError: message });
      throw new Error(message);
    }

    await secureTokenStorage.storeTokens({ token, refreshToken });
    await persistUser(user);

    const activeRole = available.length === 1 ? (available[0] ?? null) : null;
    if (activeRole) await persistActiveRole(activeRole);
    else await clearPersistedActiveRole();

    set({
      status: 'authenticated',
      user,
      activeRole,
      loginError: null,
      requiresSchoolCode: false,
      signingOut: false,
      signingOutBrand: null,
    });
  },

  logout: async () => {
    // One logout at a time: a second tap joins the first, never restarts it.
    if (get().signingOut) {
      while (get().signingOut) {
        await new Promise((resolve) => setTimeout(resolve, 50));
      }
      return;
    }
    const activeRole = get().activeRole;
    // Show the signing-out overlay (school logo + name) before anything is
    // cleared, and snapshot the brand while the user is still present.
    const startedAt = Date.now();
    set({ signingOut: true, signingOutBrand: signingOutBrandFor(get().user) });

    // Stop role-specific native work while the access token is still valid.
    // Shared push unregister runs for EVERY role (Admin/Office/Teacher/
    // Parent/Driver/Bus Attendant/Support/Staff) so this phone stops
    // receiving the leaving account's updates; teacher/parent also reset
    // their own push-card state.
    try {
      const { unregisterSharedPush } = await import('@shared/notifications/service');
      await unregisterSharedPush();
    } catch {
      // Push cleanup is best effort.
    }
    try {
      if (activeRole === 'teacher') {
        const { unregisterPush } = await import('@teacher/notifications/service');
        await unregisterPush();
      } else if (activeRole === 'parent') {
        const { unregisterPush } = await import('@parent/notifications/service');
        await unregisterPush();
      }
    } catch {
      // Push cleanup is best effort.
    }
    try {
      const { stopTrip } = await import('@staff/tracking/trip');
      await stopTrip({ forceLocal: true });
    } catch {
      // No staff trip was running or location modules are unavailable on this platform.
    }

    try {
      await teacherAuthApi.logout();
    } catch {
      // An expired/invalid session is still a successful local logout.
    }

    await wipeLocalSession();

    // Never flash: keep the overlay up for a minimum beat, then let the
    // login screen settle underneath before lifting it.
    const elapsed = Date.now() - startedAt;
    if (elapsed < SIGNING_OUT_MIN_MS) {
      await new Promise((resolve) => setTimeout(resolve, SIGNING_OUT_MIN_MS - elapsed));
    }
    set({
      status: 'unauthenticated',
      user: null,
      activeRole: null,
      loginError: null,
      requiresSchoolCode: false,
    });
    await new Promise((resolve) => setTimeout(resolve, SIGNING_OUT_HOLD_MS));
    set({ signingOut: false, signingOutBrand: null });
  },

  refreshProfile: async () => {
    try {
      const user = await teacherAuthApi.me();
      if (user === undefined) return;
      const available = getAvailableRoles(user);
      if (available.length === 0) {
        await get().logout();
        return;
      }
      const activeRole = roleForUserOrNull(user, get().activeRole);
      set({ user, activeRole });
      await persistUser(user);
      if (activeRole) await persistActiveRole(activeRole);
      else await clearPersistedActiveRole();
    } catch (error) {
      const status = asErrorShape(error).status;
      if (status === 401 || status === 403) {
        await wipeLocalSession();
        set({ status: 'unauthenticated', user: null, activeRole: null });
      }
    }
  },

  handleSessionExpired: () => {
    if (get().status !== 'authenticated') return;
    const activeRole = get().activeRole;
    set({ status: 'unauthenticated', user: null, activeRole: null });
    void import('@shared/notifications/service')
      .then(({ unregisterSharedPush }) => unregisterSharedPush())
      .catch(() => undefined);
    if (activeRole === 'teacher') {
      void import('@teacher/notifications/service')
        .then(({ unregisterPush }) => unregisterPush())
        .catch(() => undefined);
    } else if (activeRole === 'parent') {
      void import('@parent/notifications/service')
        .then(({ unregisterPush }) => unregisterPush())
        .catch(() => undefined);
    }
    void wipeLocalSession();
    void import('@staff/tracking/trip').then(({ stopTrip }) => stopTrip({ forceLocal: true })).catch(() => undefined);
  },

  clearLoginError: () => set({ loginError: null, requiresSchoolCode: false }),

  selectRole: (role) => {
    const available = getAvailableRoles(get().user);
    if (!available.includes(role)) return;
    set({ activeRole: role });
    void persistActiveRole(role);
  },
}));

// All role API clients share the same session and must all expire the same signed-in state.
teacherClient.setSessionExpiredHandler(() => useAuthStore.getState().handleSessionExpired());
parentClient.setSessionExpiredHandler(() => useAuthStore.getState().handleSessionExpired());
staffClient.setSessionExpiredHandler(() => useAuthStore.getState().handleSessionExpired());

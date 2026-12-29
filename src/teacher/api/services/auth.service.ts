import { SCHOOL } from '@shared/config/school';
import type { AuthUser, LoginCredentials, LoginResponse, TokenPair } from '@teacher/types/auth';
import type { ApiClient } from '../client';

/**
 * Authentication service — implements the REAL InstiFlow backend contract:
 * - POST /api/auth/login   { email, password, school_code } -> { user, token, refreshToken }
 *   school_code is always this build's compiled school (white-label):
 *   the user never types it, and another school's code is never sent.
 * - POST /api/auth/refresh { refreshToken } -> { token, refreshToken } (rotates the pair)
 * - POST /api/auth/logout  (Bearer) -> revokes the server-side session
 * - GET  /api/auth/me      (Bearer) -> current user with roles, institution, employee, teacher
 */
export function createAuthService(client: ApiClient) {
  return {
    login(credentials: LoginCredentials): Promise<LoginResponse> {
      return client.post<LoginResponse>(
        '/auth/login',
        {
          email: credentials.email,
          password: credentials.password,
          school_code: SCHOOL.code,
        },
        { auth: false, skipAuthRefresh: true },
      );
    },

    logout(): Promise<void> {
      // The access token must still be attached; refresh is intentionally not
      // attempted — a logout with an expired session is still a logout.
      return client.post<void>('/auth/logout', undefined, { skipAuthRefresh: true });
    },

    me(): Promise<AuthUser | undefined> {
      return client.get<AuthUser>('/auth/me');
    },

    refresh(refreshToken: string): Promise<TokenPair> {
      return client.post<TokenPair>(
        '/auth/refresh',
        { refreshToken },
        {
          auth: false,
          skipAuthRefresh: true,
        },
      );
    },

    changePassword(currentPassword: string, newPassword: string): Promise<void> {
      return client.put<void>('/auth/change-password', {
        current_password: currentPassword,
        new_password: newPassword,
      });
    },
  };
}

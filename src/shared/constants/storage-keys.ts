/** Shared SecureStore keys. All three role experiences use the same signed-in session. */
export const SHARED_STORAGE_KEYS = {
  accessToken: 'if.accessToken',
  refreshToken: 'if.refreshToken',
  user: 'if.user',
  activeRole: 'if.activeRole',
} as const;

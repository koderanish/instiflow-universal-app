/** SecureStore keys — sensitive session credentials only (never logged), plus small per-phone preferences. */
export const SECURE_STORE_KEYS = {
  accessToken: 'if.accessToken',
  refreshToken: 'if.refreshToken',
  user: 'if.user',
  /** Appearance and language (not secret, but small and per phone). */
  prefs: 'ift.prefs',
} as const;

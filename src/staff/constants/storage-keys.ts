/** SecureStore keys: session credentials and the running trip. */
export const SECURE_STORE_KEYS = {
  accessToken: 'if.accessToken',
  refreshToken: 'if.refreshToken',
  user: 'if.user',
  /** The route id of the trip in progress. The background task reads it, so it must outlive the screen. */
  activeTrip: 'ifs.activeTrip',
} as const;

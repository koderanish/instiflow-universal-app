import { ApiError } from './client';

/**
 * Calls `primary` and, only when the endpoint does not exist yet (404), calls `fallback`.
 * Lets the app ship before the backend: teacher-scoped endpoints fall back to the
 * institution-wide ones until they are deployed. Every other error is rethrown.
 */
export async function withNotFoundFallback<T>(primary: () => Promise<T>, fallback: () => Promise<T>): Promise<T> {
  try {
    return await primary();
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) return fallback();
    throw error;
  }
}

/**
 * Shared wire types for the InstiFlow backend API.
 *
 * The InstiFlow backend wraps successful responses in a
 * `{ success, data, message? }` envelope and errors in `{ error }`.
 */

export interface ApiEnvelope<T> {
  success: boolean;
  data: T;
  message?: string;
}

export interface ApiErrorBody {
  error?: string | { code?: string; message?: string; distance_meters?: number };
  message?: string;
  /** Machine code, e.g. OUTSIDE_SCHOOL_LOCATION on a blocked attendance scan. */
  code?: string;
  error_code?: string;
  /** Metres from school on an OUTSIDE_SCHOOL_LOCATION scan block. */
  distance_meters?: number;
  data?: { code?: string; error_code?: string; distance_meters?: number };
  /** Returned by POST /api/auth/login when the email matches several institutions. */
  requires_institution?: boolean;
}

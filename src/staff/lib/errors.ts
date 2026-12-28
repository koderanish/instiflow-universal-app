import { ApiError } from '@staff/api/client';
import { isSchoolLocationNotSetCode, scanGeofenceErrorCopy } from '@staff/lib/attendance-qr';

/** Message for the person. Backend text is shown only for 4xx answers, which are written for people. */
export const friendlyError = (error: unknown, fallback = 'Something went wrong. Please try again.'): string => {
  if (error instanceof ApiError) {
    if (error.isNetworkError || error.isTimeout) return 'Could not reach the school. Check your internet and try again.';
    // Hard-geofence blocks get plain words, never the raw backend code.
    const geofence = scanGeofenceErrorCopy(error.backendCode, error.message, error.distanceMeters);
    if (geofence) return geofence;
    if (error.status >= 400 && error.status < 500 && error.message) return error.message;
  }
  return fallback;
};

export const isNotFound = (error: unknown): boolean => error instanceof ApiError && error.status === 404;

/** True when the backend blocked display/scan because school location is not set. */
export const isSchoolLocationNotSet = (error: unknown): boolean =>
  error instanceof ApiError
    ? isSchoolLocationNotSetCode(error.backendCode, error.message)
    : error instanceof Error
      ? isSchoolLocationNotSetCode(null, error.message)
      : false;

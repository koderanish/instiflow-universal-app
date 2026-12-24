import { ApiError } from '@staff/api/client';

/** Message for the person. Backend text is shown only for 4xx answers, which are written for people. */
export const friendlyError = (error: unknown, fallback = 'Something went wrong. Please try again.'): string => {
  if (error instanceof ApiError) {
    if (error.isNetworkError || error.isTimeout) return 'Could not reach the school. Check your internet and try again.';
    if (error.status >= 400 && error.status < 500 && error.message) return error.message;
  }
  return fallback;
};

export const isNotFound = (error: unknown): boolean => error instanceof ApiError && error.status === 404;

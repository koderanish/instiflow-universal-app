import { ApiError } from '@teacher/api/client';
import { currentT, type TFunction } from '@teacher/i18n';

export interface UserFacingError {
  title: string;
  message: string;
  /** Whether the screen should offer a retry action. */
  canRetry: boolean;
  /** Optional recovery navigation action (e.g. forced temporary password reset). */
  action?: 'change_password';
}

/**
 * Maps any thrown error to a teacher-friendly, non-technical message in the app language.
 *
 * Raw backend error strings, stack traces, and status codes are never shown
 * directly to teachers; the backend remains the source of truth for
 * authorization decisions, this layer only decides how to present them.
 */
export function toUserFacingError(error: unknown, t: TFunction = currentT()): UserFacingError {
  const generic = { title: t('errors.genericTitle'), message: t('errors.genericBody'), canRetry: true };
  if (!(error instanceof ApiError)) return generic;

  switch (true) {
    case error.isTimeout || error.isNetworkError:
      return { title: t('errors.offlineTitle'), message: t('errors.offlineBody'), canRetry: true };
    case error.status === 401:
      return { title: t('errors.sessionTitle'), message: t('errors.sessionBody'), canRetry: false };
    case error.status === 403 && error.backendCode === 'PASSWORD_CHANGE_REQUIRED':
      return {
        title: t('errors.passwordChangeTitle'),
        message: t('errors.passwordChangeBody'),
        canRetry: false,
        action: 'change_password',
      };
    case error.status === 403 && error.backendCode === 'NOT_CLASS_TEACHER':
      return { title: t('errors.notClassTeacherTitle'), message: t('errors.notClassTeacherBody'), canRetry: false };
    case error.status === 403:
      return { title: t('errors.forbiddenTitle'), message: t('errors.forbiddenBody'), canRetry: false };
    case error.status === 404:
      return { title: t('errors.notFoundTitle'), message: t('errors.notFoundBody'), canRetry: false };
    case error.status === 409:
      return { title: t('errors.conflictTitle'), message: t('errors.conflictBody'), canRetry: true };
    case error.status === 429:
      return { title: t('errors.tooManyTitle'), message: t('errors.tooManyBody'), canRetry: true };
    case error.status === 422 || error.status === 400:
      return { title: t('errors.invalidTitle'), message: t('errors.invalidBody'), canRetry: false };
    case error.status >= 500:
      return { title: t('errors.serverTitle'), message: t('errors.serverBody'), canRetry: true };
    default:
      return generic;
  }
}

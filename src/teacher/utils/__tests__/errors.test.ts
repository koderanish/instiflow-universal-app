import { ApiError } from '@teacher/api/client';
import { makeT } from '@teacher/i18n';
import { toUserFacingError } from '../errors';

describe('toUserFacingError', () => {
  it('maps network errors to an offline message with retry', () => {
    const result = toUserFacingError(
      new ApiError(0, 'offline', { code: 'network_error' }),
    );
    expect(result.canRetry).toBe(true);
    expect(result.title).toBe('No connection');
  });

  it('maps timeouts to a retryable message', () => {
    const result = toUserFacingError(new ApiError(0, 'slow', { code: 'timeout' }));
    expect(result.canRetry).toBe(true);
  });

  it('maps 401 to a session-expired message without retry', () => {
    const result = toUserFacingError(new ApiError(401, 'Invalid or expired token'));
    expect(result.title).toBe('Session expired');
    expect(result.canRetry).toBe(false);
  });

  it('maps 403 to a permission message without retry', () => {
    const result = toUserFacingError(new ApiError(403, 'Insufficient permissions'));
    expect(result.title).toBe('Not allowed');
    expect(result.canRetry).toBe(false);
  });

  it('maps NOT_CLASS_TEACHER to the class-teacher rule (en + hi)', () => {
    const en = toUserFacingError(
      new ApiError(403, 'Only the class teacher can mark attendance', { backendCode: 'NOT_CLASS_TEACHER' }),
      makeT('en'),
    );
    expect(en.title).toBe('Only the class teacher marks attendance');
    expect(en.canRetry).toBe(false);
    const hi = toUserFacingError(
      new ApiError(403, 'Only the class teacher can mark attendance', { backendCode: 'NOT_CLASS_TEACHER' }),
      makeT('hi'),
    );
    expect(hi.title).toBe('उपस्थिति सिर्फ़ क्लास टीचर लगाते हैं');
  });

  it('maps 404, 409, 429 and 5xx appropriately', () => {
    expect(toUserFacingError(new ApiError(404, 'x')).title).toBe('Not found');
    expect(toUserFacingError(new ApiError(409, 'x')).canRetry).toBe(true);
    expect(toUserFacingError(new ApiError(429, 'x')).title).toBe('Too many attempts');
    expect(toUserFacingError(new ApiError(500, 'x')).title).toBe('Server error');
    expect(toUserFacingError(new ApiError(500, 'x')).canRetry).toBe(true);
  });

  it('never leaks the raw backend message into the title or body', () => {
    const result = toUserFacingError(new ApiError(500, 'SQLSTATE 42501: permission denied'));
    expect(result.message).not.toContain('SQLSTATE');
    expect(result.title).not.toContain('SQLSTATE');
  });

  it('falls back gracefully for unknown throwables', () => {
    const result = toUserFacingError(new Error('mystery'));
    expect(result.title).toBe('Something went wrong');
    expect(result.canRetry).toBe(true);
  });

  it('speaks the language it is given', () => {
    const hindi = toUserFacingError(new ApiError(500, 'x'), makeT('hi'));
    expect(hindi.title).toBe('सर्वर में समस्या');
    expect(hindi.canRetry).toBe(true);
    expect(toUserFacingError(new ApiError(500, 'x'), makeT('en')).title).toBe('Server error');
  });
});

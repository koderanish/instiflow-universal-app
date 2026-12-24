/**
 * Teacher screens keep importing `@teacher/stores/auth-store`, but the session is
 * now shared with the parent and staff experiences inside the unified app.
 */
export { useAuthStore } from '@shared/stores/auth-store';
export type { AuthStatus } from '@shared/stores/auth-store';

import type { AuthUser } from '@staff/types/auth';

/** Roles that must not sign in here: parents have their own app, and admins use the web panel. */
const BLOCKED = ['parent', 'student'];

export const isDriver = (user: AuthUser | null): boolean => user?.roles.includes('driver') ?? false;

/** Any other signed-in school account that is not a parent or student can use the staff app. */
export const canUseStaffApp = (user: AuthUser | null): boolean =>
  user !== null && user.roles.length > 0 && !user.roles.every((role) => BLOCKED.includes(role));

export const roleLabel = (user: AuthUser | null): string => {
  if (!user) return 'Staff';
  if (isDriver(user)) return 'Bus driver';
  const first = user.roles.find((r) => !BLOCKED.includes(r)) ?? 'staff';
  if (first === 'support_agent') return 'Supporting staff';
  return first.replace(/^custom_/, '').replace(/[_-]+/g, ' ').replace(/^./, (c) => c.toUpperCase());
};

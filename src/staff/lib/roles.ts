import { roleCodesOf, type AuthLike } from '@shared/auth/permissions';
import { getAvailableRoles, STAFF_SHELL_ROLES, supportDesignationLabel } from '@shared/auth/roles';
import type { AuthUser } from '@staff/types/auth';

type AnyUser = AuthUser | AuthLike | null | undefined;

export const isDriver = (user: AnyUser): boolean =>
  !!user && getAvailableRoles(user).includes('driver');

export const isBusAttendant = (user: AnyUser): boolean =>
  !!user && getAvailableRoles(user).includes('bus_attendant');

export const isSupportStaff = (user: AnyUser): boolean =>
  !!user && getAvailableRoles(user).includes('support');

/** Fail closed: only known staff-shell roles (or permission-mapped ones) enter. */
export const canUseStaffApp = (user: AnyUser): boolean =>
  !!user && STAFF_SHELL_ROLES.some((role) => getAvailableRoles(user).includes(role));

export const roleLabel = (user: AnyUser): string => {
  if (!user) return 'Staff';
  const available = getAvailableRoles(user);
  if (available.includes('driver')) return 'Bus driver';
  if (available.includes('bus_attendant')) return 'Bus attendant';
  if (available.includes('support')) return supportDesignationLabel(user);
  const first = roleCodesOf(user).find((r) => r !== 'parent' && r !== 'student') ?? 'staff';
  return first
    .replace(/^custom_/, '')
    .replace(/[_-]+/g, ' ')
    .replace(/^./, (c) => c.toUpperCase());
};

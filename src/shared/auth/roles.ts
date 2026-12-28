import type { Href } from 'expo-router';

import type { AuthUser } from '@teacher/types/auth';

export type AppRole = 'admin' | 'teacher' | 'parent' | 'staff';

export const APP_ROLES: readonly AppRole[] = ['admin', 'teacher', 'parent', 'staff'];

/** Backend role codes that enter the full Admin experience. */
export const ADMIN_ROLE_CODES: readonly string[] = ['admin', 'super_admin'];

function normalizedRoleCodes(user: AuthUser | null): string[] {
  if (!user) return [];
  return user.roles.map((role) => role.trim().toLowerCase()).filter(Boolean);
}

export function hasAdminRole(user: AuthUser | null): boolean {
  return normalizedRoleCodes(user).some((role) => ADMIN_ROLE_CODES.includes(role));
}

/** Roles that decide which experience an account can enter after signing in. */
export function getAvailableRoles(user: AuthUser | null): AppRole[] {
  if (!user) return [];
  const roleCodes = normalizedRoleCodes(user);
  const roles: AppRole[] = [];

  // Admin is the full school experience. It replaces the generic staff shell
  // for admin accounts; RBAC narrowing for other roles builds on this later.
  const admin = hasAdminRole(user);
  if (admin) roles.push('admin');
  if (roleCodes.includes('teacher')) roles.push('teacher');
  if (roleCodes.includes('parent')) roles.push('parent');

  // Staff includes drivers, office staff, librarians and institution-defined roles. Teachers and
  // parents only get the staff experience when they also hold a non-teaching staff role.
  // An admin never gets the generic staff shell, even when the same account also
  // carries a staff/custom role: Admin already covers the whole school, and the
  // staff shell would wrongly ask the admin to scan the gate QR for attendance.
  const hasNonTeachingRole = roleCodes.some(
    (role) =>
      role !== 'parent' &&
      role !== 'student' &&
      role !== 'teacher' &&
      !ADMIN_ROLE_CODES.includes(role),
  );
  const blockedFromStaff = roleCodes.every((role) => role === 'parent' || role === 'student');
  if (!admin && hasNonTeachingRole && !blockedFromStaff) roles.push('staff');

  return roles;
}

export function homeHrefFor(role: AppRole): Href {
  switch (role) {
    case 'admin':
      return '/admin/(app)/(tabs)' as Href;
    case 'teacher':
      return '/teacher/(app)/(tabs)' as Href;
    case 'parent':
      return '/parent/(app)/(tabs)' as Href;
    case 'staff':
      return '/staff/(app)' as Href;
  }
}

export const ROLE_COPY: Record<AppRole, { title: string; subtitle: string; initials: string }> = {
  admin: {
    title: 'Admin',
    subtitle: 'Whole school — students, fees, staff, transport and reports',
    initials: 'A',
  },
  teacher: {
    title: 'Teacher',
    subtitle: 'Attendance, classes, homework, exams and messages',
    initials: 'T',
  },
  parent: {
    title: 'Parent',
    subtitle: 'Fees, progress, diary, bus and school notices',
    initials: 'P',
  },
  staff: {
    title: 'Staff',
    subtitle: 'Attendance, pay, profile and bus trips',
    initials: 'S',
  },
};

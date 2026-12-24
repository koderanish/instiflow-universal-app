import type { Href } from 'expo-router';

import type { AuthUser } from '@teacher/types/auth';

export type AppRole = 'teacher' | 'parent' | 'staff';

export const APP_ROLES: readonly AppRole[] = ['teacher', 'parent', 'staff'];

/** Roles that decide which experience an account can enter after signing in. */
export function getAvailableRoles(user: AuthUser | null): AppRole[] {
  if (!user) return [];
  const roles: AppRole[] = [];

  if (user.roles.includes('teacher')) roles.push('teacher');
  if (user.roles.includes('parent')) roles.push('parent');

  // Staff includes drivers, office staff, librarians and institution-defined roles. Teachers and
  // parents only get the staff experience when they also hold a non-teaching staff role.
  const hasNonTeachingRole = user.roles.some(
    (role) => role !== 'parent' && role !== 'student' && role !== 'teacher',
  );
  const blockedFromStaff = user.roles.every((role) => role === 'parent' || role === 'student');
  if (hasNonTeachingRole && !blockedFromStaff) roles.push('staff');

  return roles;
}

export function homeHrefFor(role: AppRole): Href {
  switch (role) {
    case 'teacher':
      return '/teacher/(app)/(tabs)' as Href;
    case 'parent':
      return '/parent/(app)/(tabs)' as Href;
    case 'staff':
      return '/staff/(app)' as Href;
  }
}

export const ROLE_COPY: Record<AppRole, { title: string; subtitle: string; initials: string }> = {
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

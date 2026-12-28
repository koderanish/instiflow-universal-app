import type { AuthUser } from '@teacher/types/auth';

import { getAvailableRoles, homeHrefFor } from '../roles';

const account = (roles: string[]): AuthUser => ({
  id: 1,
  email: 'person@school.test',
  full_name: 'Test Person',
  phone: null,
  roles,
  institution_id: 1,
  institution: null,
  employee: null,
  teacher: null,
});

describe('getAvailableRoles', () => {
  it('offers the full admin experience to admin accounts, not generic staff', () => {
    expect(getAvailableRoles(account(['admin']))).toEqual(['admin']);
    expect(getAvailableRoles(account(['super_admin']))).toEqual(['admin']);
    expect(getAvailableRoles(account(['admin', 'teacher']))).toEqual(['admin', 'teacher']);
    // Extra staff/custom roles on the same account must not reopen the generic
    // staff shell (gate-QR self-attendance) for an admin.
    expect(getAvailableRoles(account(['admin', 'support_agent']))).toEqual(['admin']);
    expect(getAvailableRoles(account(['admin', 'clerk']))).toEqual(['admin']);
    expect(getAvailableRoles(account(['super_admin', 'driver']))).toEqual(['admin']);
    expect(getAvailableRoles(account(['admin', 'teacher', 'support_agent']))).toEqual([
      'admin',
      'teacher',
    ]);
    expect(getAvailableRoles(account([' Admin ', 'custom_hr']))).toEqual(['admin']);
  });

  it('offers the teacher experience to teacher-only accounts and not staff', () => {
    expect(getAvailableRoles(account(['teacher']))).toEqual(['teacher']);
  });

  it('offers only the parent experience to parent-only accounts', () => {
    expect(getAvailableRoles(account(['parent']))).toEqual(['parent']);
  });

  it('offers the staff experience to non-teaching staff such as drivers', () => {
    expect(getAvailableRoles(account(['driver']))).toEqual(['staff']);
    expect(getAvailableRoles(account(['support_agent']))).toEqual(['staff']);
  });

  it('offers nothing to student-only accounts or signed-out users', () => {
    expect(getAvailableRoles(account(['student']))).toEqual([]);
    expect(getAvailableRoles(account([]))).toEqual([]);
    expect(getAvailableRoles(null)).toEqual([]);
  });

  it('offers every experience a multi-role account can use', () => {
    expect(getAvailableRoles(account(['teacher', 'parent', 'driver']))).toEqual([
      'teacher',
      'parent',
      'staff',
    ]);
    expect(getAvailableRoles(account(['parent', 'driver']))).toEqual(['parent', 'staff']);
    expect(getAvailableRoles(account(['teacher', 'driver']))).toEqual(['teacher', 'staff']);
  });
});

describe('homeHrefFor', () => {
  it('maps each role to its own route group', () => {
    expect(homeHrefFor('admin')).toBe('/admin/(app)/(tabs)');
    expect(homeHrefFor('teacher')).toBe('/teacher/(app)/(tabs)');
    expect(homeHrefFor('parent')).toBe('/parent/(app)/(tabs)');
    expect(homeHrefFor('staff')).toBe('/staff/(app)');
  });
});

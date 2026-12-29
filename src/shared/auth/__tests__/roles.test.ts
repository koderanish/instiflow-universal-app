import type { AuthUser } from '@teacher/types/auth';

import { getAvailableRoles, homeHrefFor } from '../roles';

const account = (roles: string[], extra: Partial<AuthUser> = {}): AuthUser => ({
  id: 1,
  email: 'person@school.test',
  full_name: 'Meera Sharma',
  phone: null,
  roles,
  institution_id: 1,
  institution: null,
  employee: null,
  teacher: null,
  ...extra,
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

  it('offers each built-in staff role its own home', () => {
    expect(getAvailableRoles(account(['driver']))).toEqual(['driver']);
    expect(getAvailableRoles(account(['bus_attendant']))).toEqual(['bus_attendant']);
    expect(getAvailableRoles(account(['support_agent']))).toEqual(['support']);
    expect(getAvailableRoles(account(['staff']))).toEqual(['staff']);
  });

  it('support designations land on Support home alone, never an Office chooser', () => {
    for (const designation of [
      'Water Attendant',
      'Gardener',
      'Cleaner',
      'Housekeeping',
      'Helper',
      'Other',
    ]) {
      const employee = {
        id: 4,
        employee_code: null,
        first_name: null,
        last_name: null,
        department: 'Support',
        designation,
        phone: null,
        email: null,
      };
      // Baseline staff/office codes beside the support role must not add
      // an Office or generic Staff chooser.
      expect(
        getAvailableRoles(
          account(['support_staff', 'office_staff', 'staff'], { employee }),
        ),
      ).toEqual(['support']);
    }
  });

  it('offers office roles the permission-filtered Admin-style menu', () => {
    for (const role of ['principal', 'accountant', 'clerk', 'coordinator', 'librarian']) {
      expect(getAvailableRoles(account([role]))).toEqual(['office']);
    }
  });

  it('fails closed for unknown/custom roles without recognized permissions', () => {
    expect(getAvailableRoles(account(['custom_unknown_role']))).toEqual([]);
    expect(
      getAvailableRoles(
        account(['custom_unknown_role'], {
          effective_permissions: ['mystery.view'],
        }),
      ),
    ).toEqual([]);
    expect(
      getAvailableRoles(account(['parent'], { effective_permissions: ['finance.view'] })),
    ).toEqual(['parent']);
  });

  it('maps custom roles by their permissions', () => {
    expect(
      getAvailableRoles(
        account(['custom_fee_officer'], {
          effective_permissions: ['finance.view'],
        }),
      ),
    ).toEqual(['office']);
    expect(
      getAvailableRoles(
        account(['custom_bus_helper'], {
          effective_permissions: [{ key: 'transport.boarding', scope: 'bus', effect: 'allow' }],
        }),
      ),
    ).toEqual(['bus_attendant']);
    expect(
      getAvailableRoles(
        account(['custom_bus_helper'], {
          effective_permissions: { 'duties.view': true },
        }),
      ),
    ).toEqual(['support']);
  });

  it('a driver holding staff permissions does not gain an office menu', () => {
    for (const permissions of [
      ['transport.view'],
      ['leave.view', 'attendance.view', 'notices.view'],
      ['transport.view', 'finance.view'],
      ['transport.trip', 'transport.view'],
    ]) {
      expect(
        getAvailableRoles(account(['driver'], { effective_permissions: permissions })),
      ).toEqual(['driver']);
    }
    // Designation-only driver, and support staff with own-leave access.
    expect(
      getAvailableRoles(
        account(['custom_transport'], {
          effective_permissions: ['transport.view'],
          employee: {
            id: 2,
            employee_code: null,
            first_name: null,
            last_name: null,
            department: null,
            designation: 'Bus Driver',
            phone: null,
            email: null,
          },
        }),
      ),
    ).toEqual(['driver']);
    expect(
      getAvailableRoles(account(['support_agent'], { effective_permissions: ['leave.view'] })),
    ).toEqual(['support']);
    expect(
      getAvailableRoles(
        account(['bus_attendant'], {
          effective_permissions: ['transport.view'],
        }),
      ),
    ).toEqual(['bus_attendant']);
  });

  it('driver-only accounts go straight to Driver, never an Office chooser', () => {
    // Live case: driver vikash saw Office + Driver. Every staff-baseline
    // shape below must resolve to Driver alone.
    const employee = (designation: string) => ({
      id: 2,
      employee_code: null,
      first_name: null,
      last_name: null,
      department: null,
      designation,
      phone: null,
      email: null,
    });
    expect(
      getAvailableRoles(
        account(['staff'], {
          effective_permissions: ['students.view', 'finance.view', 'transport.view'],
          employee: employee('Driver'),
        }),
      ),
    ).toEqual(['driver']);
    expect(
      getAvailableRoles(
        account(['driver', 'office_staff'], {
          effective_permissions: ['students.view'],
        }),
      ),
    ).toEqual(['driver']);
    expect(getAvailableRoles(account(['driver', 'school_admin']))).toEqual(['driver']);
    expect(getAvailableRoles(account(['teacher', 'office_staff']))).toEqual(['teacher']);
    expect(getAvailableRoles(account(['bus_attendant', 'data_entry']))).toEqual(['bus_attendant']);
    // Bus-attendant-only accounts land on Bus Attendance, never an Office chooser,
    // whatever staff-baseline permissions or generic codes they also hold.
    expect(getAvailableRoles(account(['bus_attendant', 'office_staff']))).toEqual([
      'bus_attendant',
    ]);
    expect(getAvailableRoles(account(['bus_attendant', 'school_admin']))).toEqual([
      'bus_attendant',
    ]);
    expect(
      getAvailableRoles(
        account(['bus_attendant'], {
          effective_permissions: ['transport.view', 'finance.view', 'students.view', 'leave.view'],
        }),
      ),
    ).toEqual(['bus_attendant']);
    expect(
      getAvailableRoles(
        account(['staff'], {
          effective_permissions: ['students.view', 'finance.view', 'transport.view'],
          employee: employee('Bus Attendant'),
        }),
      ),
    ).toEqual(['bus_attendant']);
    expect(getAvailableRoles(account(['support_agent', 'office_staff']))).toEqual(['support']);
    // Generic office codes alone still open the office menu.
    expect(getAvailableRoles(account(['office_staff']))).toEqual(['office']);
    expect(getAvailableRoles(account(['data_entry_operator']))).toEqual(['office']);
  });

  it('an explicit office role beside driver still opens the office menu', () => {
    expect(getAvailableRoles(account(['driver', 'accountant']))).toEqual(['office', 'driver']);
    expect(getAvailableRoles(account(['driver', 'transport_incharge']))).toEqual([
      'office',
      'driver',
    ]);
  });

  it('self-service permissions alone never map a custom role to office', () => {
    expect(
      getAvailableRoles(
        account(['custom_person'], {
          effective_permissions: ['leave.view', 'attendance.view', 'notices.view'],
        }),
      ),
    ).toEqual([]);
    expect(
      getAvailableRoles(
        account(['custom_driver'], {
          effective_permissions: ['transport.trip', 'transport.view'],
        }),
      ),
    ).toEqual(['driver']);
  });

  it('a teacher holding view permissions does not gain an office menu', () => {
    expect(
      getAvailableRoles(
        account(['teacher'], {
          effective_permissions: ['attendance.view', 'students.view'],
        }),
      ),
    ).toEqual(['teacher']);
  });

  it('blocks web-only channel accounts from the app', () => {
    expect(getAvailableRoles(account(['accountant'], { channel: 'web' }))).toEqual([]);
    expect(getAvailableRoles(account(['accountant'], { channel: 'both' }))).toEqual(['office']);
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
      'driver',
    ]);
    expect(getAvailableRoles(account(['parent', 'driver']))).toEqual(['parent', 'driver']);
    expect(getAvailableRoles(account(['teacher', 'driver']))).toEqual(['teacher', 'driver']);
  });
});

describe('homeHrefFor', () => {
  it('maps each role to its own route group', () => {
    expect(homeHrefFor('admin')).toBe('/admin/(app)/(tabs)');
    expect(homeHrefFor('teacher')).toBe('/teacher/(app)/(tabs)');
    expect(homeHrefFor('parent')).toBe('/parent/(app)/(tabs)');
    expect(homeHrefFor('staff')).toBe('/staff/(app)');
    expect(homeHrefFor('office')).toBe('/admin/(app)/(tabs)');
    expect(homeHrefFor('driver')).toBe('/staff/(app)');
    expect(homeHrefFor('bus_attendant')).toBe('/staff/(app)');
    expect(homeHrefFor('support')).toBe('/staff/(app)');
  });
});

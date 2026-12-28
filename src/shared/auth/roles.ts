import type { Href } from 'expo-router';

import {
  bareRoleCode,
  hasAdminRole,
  isMobileChannelAllowed,
  normalizeCode,
  permissionSetAllows,
  permissionSetOf,
  roleCodesOf,
  type AuthLike,
} from './permissions';

export { ADMIN_ROLE_CODES, hasAdminRole } from './permissions';

/**
 * Experiences an account can enter. `office` is the Admin-style module menu
 * filtered by permissions (principal, accountant, clerk, coordinator and
 * institution-defined administrative roles). Driver, bus attendant and
 * support staff each get their own home inside the staff shell; `staff` is
 * the plain known-staff home. Unknown roles fail closed: they only enter an
 * experience when their permissions clearly map to one.
 */
export type AppRole =
  'admin' | 'office' | 'teacher' | 'parent' | 'driver' | 'bus_attendant' | 'support' | 'staff';

export const APP_ROLES: readonly AppRole[] = [
  'admin',
  'office',
  'teacher',
  'parent',
  'driver',
  'bus_attendant',
  'support',
  'staff',
];

export function isAppRole(value: unknown): value is AppRole {
  return typeof value === 'string' && (APP_ROLES as readonly string[]).includes(value);
}

/** Staff-shell variants (everything that lives under /staff). */
export const STAFF_SHELL_ROLES: readonly AppRole[] = [
  'driver',
  'bus_attendant',
  'support',
  'staff',
];

export const OFFICE_ROLE_CODES: readonly string[] = [
  'principal',
  'vice_principal',
  'accountant',
  'clerk',
  'coordinator',
  'academic_coordinator',
  'transport_incharge',
  'teacher_incharge',
  'exam_incharge',
  'fee_incharge',
  'librarian',
  'receptionist',
  'front_desk',
  'hr',
  'hr_manager',
  'office_staff',
  'office_admin',
  'school_admin',
  'data_entry',
  'data_entry_operator',
  'admission_officer',
  'counsellor',
  'counselor',
];

export const DRIVER_ROLE_CODES: readonly string[] = ['driver', 'bus_driver'];

/**
 * Office codes generic enough to be a plain-staff fallback. Alone they open
 * the office menu; beside a known home role (Driver, Teacher, Bus
 * Attendant, Support) they must not add an Office chooser — only a genuine
 * office role (principal, accountant, clerk, incharge, ...) does that.
 */
export const GENERIC_OFFICE_ROLE_CODES: readonly string[] = [
  'office_staff',
  'school_admin',
  'data_entry',
  'data_entry_operator',
];

export const BUS_ATTENDANT_ROLE_CODES: readonly string[] = [
  'bus_attendant',
  'attendant',
  'conductor',
  'bus_conductor',
  'transport_attendant',
];

export const SUPPORT_ROLE_CODES: readonly string[] = [
  'support_agent',
  'support_staff',
  'supporting_staff',
  'support',
  'helper',
  'cleaner',
  'housekeeping',
  'housekeeping_staff',
  'gardener',
  'mali',
  'water_attendant',
  'peon',
  'watchman',
  'security_guard',
  'security',
  'sweeper',
  'caretaker',
  'cook',
  'kitchen_staff',
  'ayah',
];

export const GENERIC_STAFF_ROLE_CODES: readonly string[] = ['staff', 'employee', 'general_staff'];

/** Support designations shown in the app, in menu order. */
export const SUPPORT_DESIGNATIONS = [
  'Water Attendant',
  'Gardener / Mali',
  'Cleaner',
  'Housekeeping',
  'Helper',
  'Other',
] as const;

function designationOf(user: AuthLike | null | undefined): string {
  if (!user) return '';
  const employee =
    user.employee !== null && typeof user.employee === 'object'
      ? (user.employee as Record<string, unknown>)
      : {};
  return normalizeCode(employee.designation ?? user.designation);
}

function designationMatches(designation: string, words: readonly string[]): boolean {
  return words.some((word) => designation === word || designation.includes(word));
}

/** Human label for a support-staff designation (Water Attendant, Mali, ...). */
export function supportDesignationLabel(user: AuthLike | null | undefined): string {
  const designation = designationOf(user);
  const codes = roleCodesOf(user).map(bareRoleCode);
  const has = (words: readonly string[]) =>
    designationMatches(designation, words) || codes.some((code) => words.includes(code));
  if (has(['water_attendant', 'water'])) return 'Water Attendant';
  if (has(['gardener', 'mali'])) return 'Gardener / Mali';
  if (has(['cleaner', 'sweeper'])) return 'Cleaner';
  if (has(['housekeeping'])) return 'Housekeeping';
  if (has(['helper', 'peon', 'ayah'])) return 'Helper';
  if (designation) {
    return designation.replace(/_/g, ' ').replace(/\b\w/g, (letter) => letter.toUpperCase());
  }
  return 'Support Staff';
}

/**
 * Permission prefixes that clearly belong to the Admin-style module menu.
 * Self-service keys every staff member holds (own attendance, own leave,
 * reading notices) are not office access and stay out on purpose.
 */
const OFFICE_PERMISSION_PREFIXES = [
  'students.',
  'academics.',
  'staff.',
  'payroll.',
  'finance.',
  'transport.view',
  'transport.manage',
  'communication.',
  'reports.',
  'admissions.',
  'library.',
  'exams.',
  'classes.',
  'subjects.',
  'timetable.',
];

function permissionsSuggestOffice(user: AuthLike): boolean {
  const set = permissionSetOf(user);
  if (set.allow.has('*')) return true;
  for (const key of set.allow) {
    if (
      OFFICE_PERMISSION_PREFIXES.some(
        (prefix) => key === prefix.slice(0, -1) || key.startsWith(prefix),
      )
    ) {
      return true;
    }
  }
  return false;
}

function permissionsSuggest(user: AuthLike, keys: readonly string[]): boolean {
  const set = permissionSetOf(user);
  return keys.some((key) => permissionSetAllows(set, key));
}

/**
 * Experiences this account may enter, in picker order.
 *
 * Fail-closed rules:
 * - admin never gets the generic staff shell (Admin covers the school and
 *   uses the Admin shell for attendance QR);
 * - an unknown/custom role with no recognized permissions gets nothing —
 *   there is no generic-staff fail-open;
 * - a custom role whose permissions map to school modules gets the
 *   permission-filtered office menu, never the full Admin menu;
 * - a web-only channel account gets no mobile experience.
 */
export function getAvailableRoles(user: AuthLike | null | undefined): AppRole[] {
  if (!user || !isMobileChannelAllowed(user)) return [];
  const codes = roleCodesOf(user).map(bareRoleCode);
  const designation = designationOf(user);
  const roles: AppRole[] = [];
  const add = (role: AppRole) => {
    if (!roles.includes(role)) roles.push(role);
  };
  const hasCode = (list: readonly string[]) => codes.some((code) => list.includes(code));

  const admin = hasAdminRole(user);
  if (admin) add('admin');

  const teacher = codes.includes('teacher');
  const parent = codes.includes('parent');
  // A known role with its own home never gains the office menu from
  // permissions alone: a driver holding transport.view or leave.view stays
  // a driver, a teacher holding students.view stays a teacher. Only an
  // explicit office role code/designation (driver + accountant, say) or a
  // custom/unknown role mapped by its permissions opens the office menu.
  const knownHomeRole =
    teacher ||
    parent ||
    codes.includes('student') ||
    hasCode(DRIVER_ROLE_CODES) ||
    hasCode(BUS_ATTENDANT_ROLE_CODES) ||
    hasCode(SUPPORT_ROLE_CODES) ||
    designationMatches(designation, [
      'driver',
      'bus_attendant',
      'conductor',
      'water_attendant',
      'gardener',
      'mali',
      'cleaner',
      'housekeeping',
      'helper',
      'peon',
      'watchman',
      'sweeper',
      'caretaker',
      'cook',
    ]);
  // Permission-suggested experiences are for custom/unknown staff roles.
  const permissionSuggestAllowed =
    codes.length === 0 || codes.some((code) => !['teacher', 'parent', 'student'].includes(code));
  // A custom transport role that drives or boards students is staff-shell,
  // not office, even when it also holds transport.view.
  const transportStaffByPermission = permissionsSuggest(user, [
    'transport.trip',
    'transport.drive',
    'transport.driver',
    'transport.boarding',
    'transport.attendant',
    'attendant.view',
  ]);

  if (!admin) {
    const officeByCode = knownHomeRole
      ? OFFICE_ROLE_CODES.some(
          (code) => !GENERIC_OFFICE_ROLE_CODES.includes(code) && codes.includes(code),
        )
      : hasCode(OFFICE_ROLE_CODES);
    const officeByDesignation =
      !teacher &&
      designationMatches(designation, [
        'principal',
        'accountant',
        'clerk',
        'coordinator',
        'librarian',
        'receptionist',
      ]);
    if (
      officeByCode ||
      officeByDesignation ||
      (!knownHomeRole &&
        !transportStaffByPermission &&
        permissionSuggestAllowed &&
        permissionsSuggestOffice(user))
    )
      add('office');
  }

  if (teacher) add('teacher');
  if (parent) add('parent');

  if (!admin) {
    if (
      hasCode(DRIVER_ROLE_CODES) ||
      designationMatches(designation, ['driver']) ||
      (permissionSuggestAllowed &&
        permissionsSuggest(user, ['transport.trip', 'transport.drive', 'transport.driver']))
    ) {
      add('driver');
    }
    if (
      hasCode(BUS_ATTENDANT_ROLE_CODES) ||
      designationMatches(designation, ['bus_attendant', 'conductor']) ||
      (permissionSuggestAllowed &&
        permissionsSuggest(user, ['transport.boarding', 'transport.attendant', 'attendant.view']))
    ) {
      add('bus_attendant');
    }
    if (
      hasCode(SUPPORT_ROLE_CODES) ||
      designationMatches(designation, [
        'water_attendant',
        'gardener',
        'mali',
        'cleaner',
        'housekeeping',
        'helper',
        'peon',
        'watchman',
        'sweeper',
        'caretaker',
        'cook',
      ]) ||
      (permissionSuggestAllowed &&
        permissionsSuggest(user, ['support.view', 'duties.view', 'duties.manage']))
    ) {
      add('support');
    }
    // Plain known-staff home only for an explicit staff/employee role that
    // has no more specific home above.
    if (
      hasCode(GENERIC_STAFF_ROLE_CODES) &&
      !roles.some((role) => STAFF_SHELL_ROLES.includes(role))
    ) {
      add('staff');
    }
  }

  return roles;
}

/** Which staff-shell home this account uses, if any. */
export function staffShellRole(user: AuthLike | null | undefined): AppRole | null {
  const available = getAvailableRoles(user);
  return STAFF_SHELL_ROLES.find((role) => available.includes(role)) ?? null;
}

export function homeHrefFor(role: AppRole): Href {
  switch (role) {
    case 'admin':
    case 'office':
      return '/admin/(app)/(tabs)' as Href;
    case 'teacher':
      return '/teacher/(app)/(tabs)' as Href;
    case 'parent':
      return '/parent/(app)/(tabs)' as Href;
    case 'driver':
    case 'bus_attendant':
    case 'support':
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
  office: {
    title: 'Office',
    subtitle: 'Your school modules, as per your access',
    initials: 'O',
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
  driver: {
    title: 'Driver',
    subtitle: 'Bus trip, route, vehicle and attendance',
    initials: 'D',
  },
  bus_attendant: {
    title: 'Bus Attendant',
    subtitle: 'Bus attendance, my bus, students and safety',
    initials: 'B',
  },
  support: {
    title: 'Support Staff',
    subtitle: 'My duties, tasks, reports and attendance',
    initials: 'S',
  },
  staff: {
    title: 'Staff',
    subtitle: 'Attendance, pay, duties and profile',
    initials: 'S',
  },
};

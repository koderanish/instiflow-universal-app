import {
  enabledModulesOf,
  normalizeModuleKey,
  permissionSetAllows,
  permissionSetOf,
  roleCodesOf,
  bareRoleCode,
  type AuthLike,
} from '@shared/auth/permissions';

/**
 * Teacher menu access, driven by the account's effective permissions.
 *
 * Rules (fail closed):
 * - Only teacher features exist here. There is no finance, staff-management
 *   or admin entry a Teacher-only account could ever be shown, whatever
 *   permissions it happens to hold.
 * - Teaching features (school data) need an explicit grant in
 *   effective_permissions / effective_access. No grant, no menu entry and
 *   no route. An explicit deny always wins, even over an allow and even
 *   for an admin who is also a teacher.
 * - Self-service (own profile, own QR, own leave, own pay, own duties)
 *   needs no school-data grant, but an explicit deny or a switched-off
 *   bought module still hides it.
 * - Bought-module gating: when the API lists enabled modules, a feature
 *   shows only if one of its modules is enabled. When the API sends no
 *   module list, menus are not hidden on guesswork (the backend still
 *   enforces entitlement) — the same rule the Admin menu uses.
 */

/** Build stamp shown in Teacher profile footer for live verification. */
export const TEACHER_BUILD = 'teacher-stable-10';

export type TeacherFeature =
  | 'today'
  | 'diary'
  | 'messages'
  | 'noticeSend'
  | 'profile'
  | 'schedule'
  | 'students'
  | 'classes'
  | 'attendance'
  | 'homework'
  | 'marks'
  | 'exams'
  | 'syllabus'
  | 'studentLeave'
  | 'myLeave'
  | 'duties'
  | 'pay'
  | 'notifications'
  | 'myQr'
  | 'gateCheckIn'
  | 'scanStaff'
  | 'help'
  | 'addStudent'
  | 'addSubject';

interface FeatureRule {
  /** Self-service: own data only, no school-data grant required. */
  self?: boolean;
  /** Any one grant opens the feature. Empty for self-service. */
  permissions: readonly string[];
  /** Bought-module candidates; any one enabled module opens the feature. */
  modules: readonly string[];
}

export const TEACHER_FEATURES: Record<TeacherFeature, FeatureRule> = {
  today: { self: true, permissions: [], modules: [] },
  profile: { self: true, permissions: [], modules: [] },
  help: { self: true, permissions: [], modules: [] },
  myLeave: { self: true, permissions: [], modules: ['staff', 'attendance'] },
  myQr: { self: true, permissions: [], modules: ['staff', 'attendance'] },
  gateCheckIn: { self: true, permissions: [], modules: ['staff', 'attendance'] },
  duties: { self: true, permissions: ['duties.view'], modules: ['staff', 'payroll'] },
  pay: { self: true, permissions: ['payroll.view'], modules: ['payroll', 'staff'] },
  notifications: {
    // Notice reads also accept the teacher baseline student-registry key on
    // the backend, so a baseline teacher is not locked out of notices.
    permissions: ['communication.view', 'notices.view', 'communication.edit', 'notices.edit', 'masterdata.viewstudentregistry', 'students.view'],
    modules: ['communication'],
  },
  diary: {
    permissions: [
      'academics.view',
      'academics.edit',
      'class_logs.view',
      'class_logs.edit',
      'classlogs.view',
      'daily_log.view',
      'diary.view',
      'daily_academic.view',
      'daily_academic.edit',
      'class_log.view',
    ],
    modules: ['academics', 'daily_academic'],
  },
  messages: {
    permissions: [
      'communication.view',
      'communication.edit',
      'notices.view',
      'chat.view',
      'operations_communication.view',
      'operations_communication.edit',
      // Chat is membership-scoped for teachers and notice reads accept the
      // baseline student-registry key; without these a baseline teacher
      // (no communication grant) would lose the Messages tab entirely.
      'masterdata.viewstudentregistry',
      'students.view',
    ],
    modules: ['communication', 'operations_communication'],
  },
  noticeSend: {
    permissions: [
      'communication.edit',
      'communication.manage',
      'communication.create',
      'notices.edit',
      'notices.manage',
      'notices.create',
    ],
    modules: ['communication', 'operations_communication'],
  },
  schedule: {
    permissions: ['timetable.view', 'academics.view', 'classes.view'],
    modules: ['academics', 'timetable'],
  },
  students: {
    permissions: ['students.view', 'students.edit', 'classes.view', 'students_academic.view'],
    modules: ['students', 'students_academic', 'academics'],
  },
  classes: {
    permissions: ['classes.view', 'students.view', 'academics.view'],
    modules: ['academics', 'students', 'students_academic'],
  },
  attendance: {
    permissions: [
      'attendance.view',
      'attendance.edit',
      'attendance.manage',
      'attendance.mark',
      'attendance.create',
    ],
    modules: ['attendance', 'academics', 'students'],
  },
  homework: {
    permissions: [
      'academics.view',
      'academics.edit',
      'assignments.view',
      'assignments.edit',
      'assignments.create',
      'homework.view',
      'homework.edit',
      'daily_academic.view',
      'daily_academic.edit',
    ],
    modules: ['academics', 'daily_academic', 'students'],
  },
  marks: {
    permissions: ['academics.view', 'academics.edit', 'exams.view', 'exams.edit', 'results.view', 'results.edit'],
    modules: ['academics', 'reports'],
  },
  exams: {
    permissions: ['exams.view', 'exams.edit', 'academics.view'],
    modules: ['academics'],
  },
  syllabus: {
    permissions: ['academics.view', 'academics.edit', 'subjects.view'],
    modules: ['academics'],
  },
  studentLeave: {
    permissions: ['leave.view', 'leave.approve', 'leave.edit', 'attendance.approve', 'attendance.view', 'students.view'],
    modules: ['students', 'attendance', 'academics'],
  },
  scanStaff: {
    permissions: ['staff_attendance.scan'],
    modules: ['staff', 'attendance'],
  },
  // Add Subject keeps its exact backend key. Add Student visibility is
  // decided by canAddStudentAsClassTeacher below (class-teacher scope),
  // not by this grant alone; the rule stays for module/deny checks.
  addStudent: {
    permissions: ['masterdata.managestudents'],
    // Backend plan modules name the student registry people.students
    // (seeded in plan_modules); 'students' alone never matched live
    // enabled_modules, which hid Add Student from every class teacher.
    modules: ['students', 'students_academic', 'people.students', 'people'],
  },
  addSubject: {
    permissions: ['academics.manageacademics'],
    modules: ['academics'],
  },
};

function isTeacherAccount(user: AuthLike | null | undefined): boolean {
  if (!user) return false;
  return roleCodesOf(user).map(bareRoleCode).includes('teacher');
}

/** True when an explicit deny covers any of the feature's permission keys. */
function denied(user: AuthLike, rule: FeatureRule): boolean {
  if (rule.permissions.length === 0) return false;
  const set = permissionSetOf(user);
  // Check deny directly so an explicit deny wins even where an allow (or an
  // admin role) would otherwise open the feature.
  return rule.permissions.some((key) => denyMatches(set.deny, key));
}

function denyMatches(deny: ReadonlySet<string>, key: string): boolean {
  // Reuse the shared matcher through a one-key allow set: if the deny set
  // blocks the key itself, it matches (exact, wildcard or module grant).
  return !permissionSetAllows({ allow: new Set([key]), deny }, key);
}

function moduleAllowed(user: AuthLike, rule: FeatureRule): boolean {
  if (rule.modules.length === 0) return true;
  const enabled = enabledModulesOf(user);
  if (enabled === null) return true;
  return rule.modules.some((candidate) => enabled.has(normalizeModuleKey(candidate)));
}

/** May this account use one Teacher feature (menu entry and route)? */
export function canUseTeacherFeature(
  user: AuthLike | null | undefined,
  feature: TeacherFeature,
): boolean {
  if (!isTeacherAccount(user) || !user) return false;
  const rule = TEACHER_FEATURES[feature];
  if (denied(user, rule)) return false;
  if (!moduleAllowed(user, rule)) return false;
  if (rule.self) return true;
  const set = permissionSetOf(user);
  return rule.permissions.some((key) => permissionSetAllows(set, key));
}

/**
 * Keys whose explicit deny must hide Add Student even for a class teacher.
 * The baseline teacher holds none of these as grants — being class teacher
 * of the section is the grant (product decision), and the backend enforces
 * that section scope on create. An admin who explicitly denied student
 * management still wins.
 */
const ADD_STUDENT_DENY_KEYS = [
  'masterdata.managestudents',
  'students.create',
  'students.edit',
  'students.manage',
] as const;

/**
 * May this teacher add students to a section she is class teacher of?
 * `isClassTeacherSection` is the caller's scope check for the section on
 * screen (or any class-teacher section, on the dashboard): subject-only
 * sections never show Add Student. No permission grant is required beyond
 * that scope, but an explicit deny or a switched-off students module
 * still hides it (fail closed).
 */
export function canAddStudentAsClassTeacher(
  user: AuthLike | null | undefined,
  isClassTeacherSection: boolean,
): boolean {
  if (!isTeacherAccount(user) || !user || !isClassTeacherSection) return false;
  const rule = TEACHER_FEATURES.addStudent;
  if (!moduleAllowed(user, rule)) return false;
  const set = permissionSetOf(user);
  return !ADD_STUDENT_DENY_KEYS.some((key) => denyMatches(set.deny, key));
}

/** Every Teacher feature this account may use, for menu building. */
export function teacherFeaturesOf(user: AuthLike | null | undefined): TeacherFeature[] {
  return (Object.keys(TEACHER_FEATURES) as TeacherFeature[]).filter((feature) =>
    canUseTeacherFeature(user, feature),
  );
}

const SEGMENT_FEATURE: Record<string, TeacherFeature> = {
  diary: 'diary',
  'class-log': 'diary',
  messages: 'messages',
  profile: 'profile',
  schedule: 'schedule',
  students: 'students',
  classes: 'classes',
  attendance: 'attendance',
  assignments: 'homework',
  marks: 'marks',
  exams: 'exams',
  syllabus: 'syllabus',
  communication: 'noticeSend',
  leave: 'myLeave',
  duties: 'duties',
  pay: 'pay',
  notifications: 'notifications',
  'my-qr': 'myQr',
  'self-attendance': 'gateCheckIn',
  'scan-staff': 'scanStaff',
  help: 'help',
};

/**
 * Feature guarding a teacher route, from expo-router segments such as
 * ['teacher', '(app)', 'attendance'] or ['teacher', '(app)', '(tabs)', 'diary'].
 * Null means no feature gate (Today, change-password).
 */
export function teacherFeatureForSegments(
  segments: readonly string[],
): TeacherFeature | null {
  const parts = segments.filter((s) => s && !s.startsWith('('));
  if (parts[0] === 'teacher') parts.shift();
  const head = parts[0];
  if (!head || head === 'index' || head === 'change-password') return null;
  return SEGMENT_FEATURE[head] ?? null;
}

import type { ComponentProps } from 'react';
import type { Ionicons } from '@expo/vector-icons';

import { canAccessModule, type AuthLike } from '@shared/auth/permissions';

export type IoniconName = ComponentProps<typeof Ionicons>['name'];

/**
 * Admin module registry — the full school, one entry per module, in menu
 * order: School, Academics, People, Finance, Transport, Communication,
 * Reports. The More tab is the only full menu; Today shows numbers and
 * quick work only, so nothing is listed twice.
 *
 * Admin sees everything. Each entry carries the permission key that gates
 * it for other roles (principal, accountant, clerk, custom roles): the same
 * registry drives their menus, filtered by `effective_permissions` and the
 * school's bought modules instead of a second hand-built menu.
 */

export interface AdminField {
  key: string;
  label: string;
  required?: boolean;
  keyboard?: 'default' | 'numeric' | 'phone-pad' | 'email-address';
  placeholder?: string;
  /** Send as number when the text is numeric. */
  numeric?: boolean;
}

export interface AdminAction {
  key: string;
  label: string;
  /** Path template; `:id` is replaced with the record id. */
  path: string;
  method?: 'POST' | 'PATCH' | 'PUT';
  body?: Record<string, unknown>;
  /** Only show when record[whenKey] is one of whenValues (case-insensitive). */
  whenKey?: string;
  whenValues?: readonly string[];
  confirm?: string;
  danger?: boolean;
}

export interface AdminModule {
  key: string;
  title: string;
  subtitle: string;
  icon: IoniconName;
  group: 'School' | 'Academics' | 'People' | 'Finance' | 'Transport' | 'Communication' | 'Reports';
  /** Permission key for the RBAC filter. Admin always passes. */
  permission: string;
  /** Any one of these also opens the module (read surfaces). */
  permissionAlternatives?: readonly string[];
  /** GET list endpoint. Omit for hub-only entries that route elsewhere. */
  listPath?: string;
  /** Named array inside the payload that holds this module's rows. */
  rowsKey?: string;
  searchParam?: string;
  /** Fixed query params always sent with the list request. */
  fixedQuery?: Record<string, string>;
  /** Detail endpoint template (`:id`); tapping a row expands the profile. */
  detailPath?: string;
  /** Route template (`:id`) opened when a row is tapped. */
  rowHref?: string;
  titleKeys: readonly string[];
  subtitleKeys: readonly string[];
  badgeKeys?: readonly string[];
  amountKeys?: readonly string[];
  createPath?: string;
  createLabel?: string;
  createFields?: readonly AdminField[];
  actions?: readonly AdminAction[];
  emptyText: string;
}

const nameKeys = ['full_name', 'name', 'title', 'student_name', 'employee_name'] as const;

export const ADMIN_MODULES: readonly AdminModule[] = [
  {
    key: 'students',
    title: 'Students',
    subtitle: 'All students, search and profiles',
    icon: 'people-outline',
    group: 'School',
    permission: 'students.view',
    listPath: '/students',
    searchParam: 'search',
    // Light single-record endpoint: the heavy /profile aggregate (12 sections
    // + siblings) times out on the free backend, so the tap showed
    // "Profile could not load". /students/:id carries class, section, roll,
    // guardian, fees and attendance in one query.
    detailPath: '/students/:id',
    titleKeys: nameKeys,
    subtitleKeys: ['admission_no', 'class_name', 'section_name', 'status'],
    badgeKeys: ['status'],
    emptyText: 'No students found.',
  },
  {
    key: 'parents',
    title: 'Parents',
    subtitle: 'Guardians and their children',
    icon: 'heart-outline',
    group: 'School',
    permission: 'students.view',
    listPath: '/guardians/parents',
    searchParam: 'search',
    detailPath: '/guardians/:id',
    titleKeys: nameKeys,
    subtitleKeys: ['mobile', 'phone', 'relation', 'email'],
    emptyText: 'No parents found.',
  },
  {
    key: 'classes',
    title: 'Classes & Sections',
    subtitle: 'Classes, sections and class teachers',
    icon: 'grid-outline',
    group: 'Academics',
    permission: 'academics.view',
    listPath: '/classes',
    titleKeys: ['name', 'class_name'],
    subtitleKeys: ['code', 'level', 'students_count', 'status'],
    badgeKeys: ['status'],
    createPath: '/classes',
    createLabel: 'Add class',
    createFields: [
      { key: 'name', label: 'Class name', required: true, placeholder: 'Class 6' },
      { key: 'code', label: 'Code', placeholder: 'CLS-06' },
    ],
    emptyText: 'No classes yet.',
  },
  {
    key: 'attendance',
    title: 'Attendance',
    subtitle: 'Student attendance records',
    icon: 'checkmark-done-outline',
    group: 'Academics',
    permission: 'attendance.view',
    listPath: '/attendance',
    titleKeys: ['student_name', 'full_name', 'name'],
    subtitleKeys: ['attendance_date', 'date', 'class_name', 'status'],
    badgeKeys: ['status'],
    emptyText: 'No attendance records yet.',
  },
  {
    key: 'subjects',
    title: 'Subjects',
    subtitle: 'Subjects by class',
    icon: 'book-outline',
    group: 'Academics',
    permission: 'academics.view',
    listPath: '/subjects',
    titleKeys: ['name', 'subject_name'],
    subtitleKeys: ['code', 'class_name', 'status'],
    badgeKeys: ['status'],
    createPath: '/subjects',
    createLabel: 'Add subject',
    createFields: [
      { key: 'name', label: 'Subject name', required: true, placeholder: 'Mathematics' },
      { key: 'code', label: 'Code', placeholder: 'MATH' },
      { key: 'classId', label: 'Class ID', numeric: true, keyboard: 'numeric' },
    ],
    emptyText: 'No subjects yet.',
  },
  {
    key: 'timetable',
    title: 'Timetable',
    subtitle: 'Periods and weekly slots',
    icon: 'time-outline',
    group: 'Academics',
    permission: 'academics.view',
    listPath: '/timetable',
    titleKeys: ['subject_name', 'class_name', 'name'],
    subtitleKeys: ['day_of_week', 'day', 'start_time', 'teacher_name'],
    emptyText: 'No timetable slots yet.',
  },
  {
    key: 'daily-log',
    title: 'Daily Log',
    subtitle: 'What was taught, what is left',
    icon: 'journal-outline',
    group: 'Academics',
    permission: 'academics.view',
    listPath: '/class-logs',
    createPath: '/class-logs',
    createLabel: 'Add daily log',
    createFields: [
      { key: 'log_date', label: 'Date (YYYY-MM-DD)', required: true, placeholder: '2026-12-28' },
      { key: 'class_name', label: 'Class', required: true, placeholder: 'Class 1' },
      { key: 'section', label: 'Section', placeholder: 'A' },
      { key: 'subject', label: 'Subject', required: true, placeholder: 'Mathematics' },
      { key: 'topic', label: 'What was taught', placeholder: 'Addition' },
      { key: 'remaining_topics', label: 'What is left', placeholder: 'Subtraction' },
      { key: 'homework', label: 'Homework', placeholder: 'Page 12, Q1-5' },
    ],
    titleKeys: ['subject_name', 'class_name', 'topics_covered', 'title'],
    subtitleKeys: ['log_date', 'date', 'teacher_name', 'remaining_topics'],
    emptyText: 'No daily logs yet.',
  },
  {
    key: 'exams',
    title: 'Exams',
    subtitle: 'Exam schedule and status',
    icon: 'document-text-outline',
    group: 'Academics',
    permission: 'academics.view',
    listPath: '/exams',
    titleKeys: ['name', 'title', 'exam_name'],
    subtitleKeys: ['exam_type', 'start_date', 'status'],
    badgeKeys: ['status'],
    emptyText: 'No exams yet.',
  },
  {
    key: 'results',
    title: 'Results',
    subtitle: 'Published results and marks',
    icon: 'ribbon-outline',
    group: 'Academics',
    permission: 'academics.view',
    listPath: '/results',
    titleKeys: ['student_name', 'exam_name', 'name'],
    subtitleKeys: ['class_name', 'percentage', 'grade', 'status'],
    badgeKeys: ['status'],
    emptyText: 'No results yet.',
  },
  {
    key: 'staff',
    title: 'Staff',
    subtitle: 'Teachers, office, drivers — everyone',
    icon: 'briefcase-outline',
    group: 'People',
    permission: 'staff.view',
    listPath: '/employees',
    searchParam: 'search',
    titleKeys: nameKeys,
    subtitleKeys: ['designation', 'department', 'employee_code', 'status'],
    badgeKeys: ['status'],
    createPath: '/employees/staff',
    createLabel: 'Add staff',
    createFields: [
      { key: 'full_name', label: 'Full name', required: true, placeholder: 'Meera Sharma' },
      { key: 'phone', label: 'Mobile', keyboard: 'phone-pad', placeholder: '9876543210' },
      { key: 'email', label: 'Email', keyboard: 'email-address' },
      { key: 'designation', label: 'Designation', placeholder: 'Teacher' },
      { key: 'department', label: 'Department', placeholder: 'Academics' },
      { key: 'monthly_salary', label: 'Monthly salary', numeric: true, keyboard: 'numeric' },
    ],
    emptyText: 'No staff found.',
  },
  {
    key: 'leave',
    title: 'Leave Requests',
    subtitle: 'Approve or reject staff leave',
    icon: 'calendar-outline',
    group: 'People',
    permission: 'staff.leave',
    permissionAlternatives: ['staff.manage', 'attendance.approve', 'staff.approve'],
    listPath: '/leave-requests',
    fixedQuery: { type: 'staff' },
    titleKeys: ['employee_name', 'applicant_name', 'staff_name', 'user_name', 'requested_by_name', 'full_name', 'name'],
    subtitleKeys: ['leave_type', 'start_date', 'end_date', 'reason', 'status'],
    badgeKeys: ['status'],
    actions: [
      {
        key: 'approve',
        label: 'Approve',
        path: '/leave-requests/:id/review',
        method: 'PUT',
        body: { status: 'approved' },
        whenKey: 'status',
        whenValues: ['pending'],
        confirm: 'Approve this leave?',
      },
      {
        key: 'reject',
        label: 'Reject',
        path: '/leave-requests/:id/review',
        method: 'PUT',
        body: { status: 'rejected', review_note: 'Rejected from Admin app' },
        whenKey: 'status',
        whenValues: ['pending'],
        confirm: 'Reject this leave?',
        danger: true,
      },
    ],
    emptyText: 'No leave requests.',
  },
  {
    key: 'payroll',
    title: 'Payroll',
    subtitle: 'Salary and payslips',
    icon: 'wallet-outline',
    group: 'People',
    permission: 'payroll.view',
    listPath: '/payroll',
    titleKeys: ['employee_name', 'full_name', 'name'],
    subtitleKeys: ['month', 'status', 'net_salary'],
    badgeKeys: ['status'],
    amountKeys: ['net_salary', 'net_pay', 'amount'],
    emptyText: 'No payroll records yet.',
  },
  {
    key: 'support-duties',
    title: 'Support Duties',
    subtitle: "Give today's work to support staff",
    icon: 'clipboard-outline',
    group: 'People',
    permission: 'duties.manage',
    permissionAlternatives: ['staff.manage', 'duties.view'],
    listPath: '/duties/tasks',
    fixedQuery: { today: 'true' },
    titleKeys: ['title', 'duty_label', 'duty_type', 'name'],
    subtitleKeys: ['employee_name', 'employee_designation', 'location', 'start_time', 'priority'],
    badgeKeys: ['status'],
    emptyText: 'No duties for today. Give the first duty above.',
  },
  {
    key: 'dues',
    title: 'Fee Dues',
    subtitle: 'Who has to pay, how much',
    icon: 'alert-circle-outline',
    group: 'Finance',
    permission: 'finance.view',
    permissionAlternatives: ['finance.collect', 'finance.manage', 'finance.edit'],
    // Canonical dues: fee-engine + legacy balance > 0, the exact source
    // behind the dashboard pending total. /finance/reports is the
    // fee-head aggregate (Finance Report below), not per-student dues.
    listPath: '/fee-engine/dues',
    searchParam: 'search',
    titleKeys: ['student_name', 'full_name', 'name', 'student'],
    subtitleKeys: ['admission_no', 'class_name', 'section', 'due_date', 'status'],
    badgeKeys: ['status'],
    amountKeys: ['balance', 'total_outstanding', 'due_amount', 'pending_amount', 'amount_due'],
    emptyText: 'No dues. All clear.',
  },
  {
    key: 'receipts',
    title: 'Receipts',
    subtitle: 'Collected fees and receipts',
    icon: 'receipt-outline',
    group: 'Finance',
    permission: 'finance.view',
    permissionAlternatives: ['finance.collect', 'finance.manage', 'finance.edit'],
    listPath: '/fee-engine/receipts',
    searchParam: 'search',
    titleKeys: ['student_name', 'receipt_no', 'receipt_number', 'name'],
    subtitleKeys: ['receipt_no', 'payment_date', 'method', 'payment_mode', 'status'],
    badgeKeys: ['status'],
    amountKeys: ['amount', 'amount_paid', 'total_amount'],
    emptyText: 'No receipts yet.',
  },
  {
    key: 'transport',
    title: 'Routes',
    subtitle: 'Tap a route: bus, driver, attendant, stops, students',
    icon: 'bus-outline',
    group: 'Transport',
    permission: 'transport.view',
    listPath: '/routes',
    searchParam: 'search',
    detailPath: '/routes/:id',
    createPath: '/routes',
    createLabel: 'Add route',
    createFields: [
      { key: 'name', label: 'Route name', required: true, placeholder: 'Route A' },
      { key: 'startTime', label: 'Start time', placeholder: '07:00' },
      { key: 'arrivalTime', label: 'School arrival time', placeholder: '08:00' },
    ],
    titleKeys: ['name', 'route_name', 'vehicle_number'],
    subtitleKeys: ['driver', 'vehicle', 'operationalStatus', 'status'],
    badgeKeys: ['status'],
    emptyText: 'No routes yet.',
  },
  {
    key: 'vehicles',
    title: 'Buses',
    subtitle: 'Vehicles, papers and seats',
    icon: 'bus-outline',
    group: 'Transport',
    permission: 'transport.view',
    listPath: '/vehicles',
    searchParam: 'search',
    titleKeys: ['name', 'number', 'plate'],
    subtitleKeys: ['number', 'driver', 'route', 'status'],
    badgeKeys: ['complianceStatus', 'status'],
    emptyText: 'No buses yet.',
  },
  {
    key: 'drivers',
    title: 'Drivers',
    subtitle: 'Drivers, licence and bus',
    icon: 'person-outline',
    group: 'Transport',
    permission: 'transport.view',
    listPath: '/drivers',
    searchParam: 'search',
    titleKeys: nameKeys,
    subtitleKeys: ['mobile', 'vehicle', 'route', 'status'],
    badgeKeys: ['licenseStatus', 'status'],
    emptyText: 'No drivers yet.',
  },
  {
    key: 'bus-live',
    title: 'Bus Live',
    subtitle: 'Last bus location update',
    icon: 'location-outline',
    group: 'Transport',
    permission: 'transport.view',
    listPath: '/transport/report',
    rowsKey: 'locations',
    titleKeys: ['route', 'routeId'],
    subtitleKeys: ['lastLocationAt', 'ageSeconds'],
    emptyText: 'No bus location yet.',
  },
  {
    key: 'chat',
    title: 'Chat',
    subtitle: 'Groups and parent chats',
    icon: 'chatbubbles-outline',
    group: 'Communication',
    permission: 'communication.view',
    listPath: '/conversations',
    rowHref: '/admin/chat/:id',
    titleKeys: ['name', 'title', 'participant_name'],
    subtitleKeys: ['last_message', 'parent_name', 'member_count'],
    emptyText: 'No chats yet.',
  },
  {
    key: 'notices',
    title: 'Notices',
    subtitle: 'School notices and updates',
    icon: 'megaphone-outline',
    group: 'Communication',
    permission: 'communication.view',
    listPath: '/notices',
    titleKeys: ['title', 'name'],
    subtitleKeys: ['audience', 'created_at', 'status'],
    badgeKeys: ['status'],
    emptyText: 'No notices yet.',
  },
  {
    key: 'report-students',
    title: 'Student Report',
    subtitle: 'Students, attendance and fees',
    icon: 'people-outline',
    group: 'Reports',
    permission: 'reports.view',
    listPath: '/students/reports',
    searchParam: 'search',
    titleKeys: nameKeys,
    subtitleKeys: ['admissionNo', 'class', 'section', 'attendance', 'feeStatus'],
    badgeKeys: ['status'],
    emptyText: 'No student report data.',
  },
  {
    key: 'report-attendance',
    title: 'Attendance Report',
    subtitle: 'Class attendance, last 30 days',
    icon: 'checkmark-circle-outline',
    group: 'Reports',
    permission: 'reports.view',
    listPath: '/attendance/reports',
    titleKeys: ['class', 'classId'],
    subtitleKeys: ['section', 'students', 'present', 'absent', 'average'],
    emptyText: 'No attendance report data.',
  },
  {
    key: 'report-academic',
    title: 'Academic Report',
    subtitle: 'Exam results and pass rate',
    icon: 'school-outline',
    group: 'Reports',
    permission: 'reports.view',
    listPath: '/exams/reports/academic',
    titleKeys: ['exam', 'examId'],
    subtitleKeys: ['students', 'appeared', 'pass', 'fail', 'average'],
    emptyText: 'No academic report data.',
  },
  {
    key: 'report-finance',
    title: 'Finance Report',
    subtitle: 'Fees expected, collected, pending',
    icon: 'cash-outline',
    group: 'Reports',
    permission: 'finance.view',
    listPath: '/finance/reports',
    rowsKey: 'feeCollection',
    titleKeys: ['feeHead', 'feeHeadId'],
    subtitleKeys: ['studentsTotal', 'studentsPaid', 'studentsPending', 'collectionRate'],
    amountKeys: ['pendingVal', 'pending', 'collectedVal', 'expectedVal'],
    emptyText: 'No finance report data.',
  },
];

export function moduleByKey(key: string | undefined): AdminModule | undefined {
  return ADMIN_MODULES.find((entry) => entry.key === key);
}

export const ADMIN_GROUPS: readonly AdminModule['group'][] = [
  'School',
  'Academics',
  'People',
  'Finance',
  'Transport',
  'Communication',
  'Reports',
];

/** Modules of one group, in registry order. */
export function modulesInGroup(group: AdminModule['group']): readonly AdminModule[] {
  return ADMIN_MODULES.filter((entry) => entry.group === group);
}

/** Modules this account may open (admin: all; office roles: permission-filtered). */
export function visibleModules(user: AuthLike | null | undefined): readonly AdminModule[] {
  if (!user) return [];
  return ADMIN_MODULES.filter((entry) => canAccessModule(user, entry));
}

export function canOpenModule(user: AuthLike | null | undefined, key: string | undefined): boolean {
  const entry = moduleByKey(key);
  return !!entry && !!user && canAccessModule(user, entry);
}

/** Groups that still have at least one visible module, in menu order. */
export function visibleGroups(user: AuthLike | null | undefined): readonly AdminModule['group'][] {
  const visible = visibleModules(user);
  return ADMIN_GROUPS.filter((group) => visible.some((entry) => entry.group === group));
}

export function visibleModulesInGroup(
  user: AuthLike | null | undefined,
  group: AdminModule['group'],
): readonly AdminModule[] {
  return visibleModules(user).filter((entry) => entry.group === group);
}

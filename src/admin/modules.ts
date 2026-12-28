import type { ComponentProps } from 'react';
import type { Ionicons } from '@expo/vector-icons';

export type IoniconName = ComponentProps<typeof Ionicons>['name'];

/**
 * Admin module registry — the full school, one entry per module.
 *
 * Admin sees everything. Each entry carries the permission key that will
 * gate it when RBAC narrowing lands for other roles (accountant, clerk,
 * custom roles): the same registry will drive their menus, with entries
 * filtered by `effective_permissions` instead of a second hand-built menu.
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
  group: 'School' | 'Academics' | 'People' | 'Finance' | 'Operations' | 'System';
  /** Permission key for the future RBAC filter. Admin always passes. */
  permission: string;
  /** GET list endpoint. Omit for hub-only entries that route elsewhere. */
  listPath?: string;
  searchParam?: string;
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
    key: 'daily-log',
    title: 'Daily Log',
    subtitle: 'What was taught, what is left',
    icon: 'journal-outline',
    group: 'Academics',
    permission: 'academics.view',
    listPath: '/class-logs',
    titleKeys: ['subject_name', 'class_name', 'topics_covered', 'title'],
    subtitleKeys: ['log_date', 'date', 'teacher_name', 'remaining_topics'],
    emptyText: 'No daily logs yet.',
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
    listPath: '/leave-requests',
    titleKeys: ['employee_name', 'full_name', 'name', 'leave_type'],
    subtitleKeys: ['leave_type', 'start_date', 'end_date', 'status'],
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
    key: 'dues',
    title: 'Fee Dues',
    subtitle: 'Who has to pay, how much',
    icon: 'alert-circle-outline',
    group: 'Finance',
    permission: 'finance.view',
    listPath: '/finance/reports',
    searchParam: 'search',
    titleKeys: ['student_name', 'full_name', 'name'],
    subtitleKeys: ['admission_no', 'class_name', 'dueDate', 'feeHead', 'status'],
    badgeKeys: ['status'],
    amountKeys: ['balance', 'due_amount', 'pending_amount', 'amount_due'],
    emptyText: 'No dues. All clear.',
  },
  {
    key: 'receipts',
    title: 'Receipts',
    subtitle: 'Collected fees and receipts',
    icon: 'receipt-outline',
    group: 'Finance',
    permission: 'finance.view',
    listPath: '/fees/report/collection',
    searchParam: 'search',
    titleKeys: ['student_name', 'receipt_no', 'receipt_number', 'name'],
    subtitleKeys: ['receipt_no', 'payment_date', 'method', 'payment_mode', 'status'],
    badgeKeys: ['status'],
    amountKeys: ['amount', 'amount_paid', 'total_amount'],
    emptyText: 'No receipts yet.',
  },
  {
    key: 'transport',
    title: 'Transport',
    subtitle: 'Buses, drivers and routes',
    icon: 'bus-outline',
    group: 'Operations',
    permission: 'transport.view',
    listPath: '/routes',
    titleKeys: ['name', 'route_name', 'vehicle_number'],
    subtitleKeys: ['driver_name', 'vehicle_name', 'status'],
    badgeKeys: ['status'],
    emptyText: 'No routes yet.',
  },
  {
    key: 'chat',
    title: 'Chat',
    subtitle: 'Groups and parent chats',
    icon: 'chatbubbles-outline',
    group: 'Operations',
    permission: 'communication.view',
    listPath: '/conversations',
    titleKeys: ['name', 'title', 'participant_name'],
    subtitleKeys: ['last_message', 'updated_at'],
    emptyText: 'No chats yet.',
  },
  {
    key: 'notices',
    title: 'Notices',
    subtitle: 'School notices and updates',
    icon: 'megaphone-outline',
    group: 'Operations',
    permission: 'communication.view',
    listPath: '/notices',
    titleKeys: ['title', 'name'],
    subtitleKeys: ['audience', 'created_at', 'status'],
    badgeKeys: ['status'],
    emptyText: 'No notices yet.',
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
    key: 'vehicles',
    title: 'Buses',
    subtitle: 'Fleet and papers',
    icon: 'bus-outline',
    group: 'Operations',
    permission: 'transport.view',
    listPath: '/vehicles',
    titleKeys: ['name', 'vehicle_number', 'registration_number'],
    subtitleKeys: ['registration_number', 'vehicle_type', 'status'],
    badgeKeys: ['status'],
    emptyText: 'No buses yet.',
  },
  {
    key: 'drivers',
    title: 'Drivers',
    subtitle: 'Driver list and licence',
    icon: 'car-outline',
    group: 'Operations',
    permission: 'transport.view',
    listPath: '/drivers',
    titleKeys: nameKeys,
    subtitleKeys: ['phone', 'mobile', 'license_number', 'status'],
    badgeKeys: ['status'],
    emptyText: 'No drivers yet.',
  },
  {
    key: 'reports',
    title: 'Reports',
    subtitle: 'Saved and custom reports',
    icon: 'bar-chart-outline',
    group: 'System',
    permission: 'reports.view',
    listPath: '/custom-analytics/reports',
    titleKeys: ['name', 'title'],
    subtitleKeys: ['source', 'folder', 'updated_at'],
    emptyText: 'No saved reports yet.',
  },
  {
    key: 'roles',
    title: 'Roles & Access',
    subtitle: 'Who can see and do what',
    icon: 'key-outline',
    group: 'System',
    permission: 'settings.roles',
    listPath: '/roles',
    titleKeys: ['name', 'display_name'],
    subtitleKeys: ['description', 'member_count', 'status'],
    badgeKeys: ['status'],
    emptyText: 'No roles found.',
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
  'Operations',
  'System',
];

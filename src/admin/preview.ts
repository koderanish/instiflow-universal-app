import { ADMIN_GROUPS, ADMIN_MODULES, type AdminModule } from './modules';
import {
  bareRoleCode,
  normalizeCode,
  permissionSetAllows,
  permissionSetOf,
  type AuthLike,
} from '@shared/auth/permissions';

/**
 * Admin Role Preview: a read-only look at what another role's dashboard menu
 * shows. Preview never writes — menu rows do not navigate into live screens,
 * and the admin shell redirects back to preview while it is active.
 */

export type PreviewKind = 'teacher' | 'driver' | 'bus_attendant' | 'support' | 'custom';

export interface PreviewMenuItem {
  key: string;
  label: string;
  subtitle: string;
  icon: AdminModule['icon'];
  group: string;
}

export interface PreviewTarget {
  kind: PreviewKind;
  label: string;
  /** Permission payload for custom roles, in any shape /roles may send. */
  permissions?: unknown;
  /** Backend RBAC details: [{ module, actions, scope }]. */
  permissionDetails?: unknown;
  /** Backend module levels: { finance: 'view' | 'manage' | 'off' }. */
  moduleLevels?: unknown;
  roleCode?: string;
}

const MODULE_ALIASES: Record<string, string> = {
  fee: 'finance',
  fees: 'finance',
  student: 'students',
  staff_attendance: 'staff_attendance',
  academic: 'academics',
  class: 'academics',
  classes: 'academics',
};

const FULL_ACCESS_ROLE_CODES = new Set(['admin', 'super_admin', 'institution_admin']);

/** Action keys from permission_details / module_levels payloads. */
export function actionKeysFromRolePayload(target: PreviewTarget): string[] {
  const keys: string[] = [];
  if (Array.isArray(target.permissionDetails)) {
    for (const entry of target.permissionDetails) {
      if (entry === null || typeof entry !== 'object') continue;
      const record = entry as Record<string, unknown>;
      const rawModule =
        typeof record.module === 'string'
          ? record.module
          : typeof record.module_key === 'string'
            ? record.module_key
            : '';
      const moduleId = MODULE_ALIASES[normalizeCode(rawModule)] ?? normalizeCode(rawModule);
      const actions = Array.isArray(record.actions) ? record.actions : [];
      for (const action of actions) {
        if (!moduleId || typeof action !== 'string') continue;
        const clean = normalizeCode(action);
        // Full keys arrive as 'finance.view' — never double the module.
        keys.push(clean.includes('.') ? clean : `${moduleId}.${clean}`);
      }
    }
  }
  if (
    target.moduleLevels !== null &&
    typeof target.moduleLevels === 'object' &&
    !Array.isArray(target.moduleLevels)
  ) {
    for (const [moduleId, level] of Object.entries(target.moduleLevels as Record<string, unknown>)) {
      const value = typeof level === 'string' ? level.toLowerCase() : '';
      const cleanModule = MODULE_ALIASES[normalizeCode(moduleId)] ?? normalizeCode(moduleId);
      if (value === 'view' || value === 'read') keys.push(`${cleanModule}.view`);
      else if (value && value !== 'off' && value !== 'none') keys.push(`${cleanModule}.manage`);
    }
  }
  return keys;
}

function isFullAccessTarget(target: PreviewTarget): boolean {
  const code = bareRoleCode(normalizeCode(target.roleCode ?? ''));
  if (FULL_ACCESS_ROLE_CODES.has(code)) return true;
  const label = normalizeCode(target.label);
  if (
    label === 'institution_admin' ||
    label === 'institution_administrator' ||
    label.startsWith('institution_admin_') ||
    label === 'admin' ||
    label === 'super_admin'
  ) {
    return true;
  }
  const raw = target.permissions;
  if (raw === '*' || raw === 'all') return true;
  if (Array.isArray(raw) && raw.some((entry) => entry === '*' || entry === 'all')) return true;
  if (raw !== null && typeof raw === 'object' && !Array.isArray(raw)) {
    const record = raw as Record<string, unknown>;
    if (record['*'] || record.all === true || record.all === 'full') return true;
  }
  return false;
}

export const PREVIEW_TARGETS: readonly PreviewTarget[] = [
  { kind: 'teacher', label: 'Teacher' },
  { kind: 'driver', label: 'Driver' },
  { kind: 'bus_attendant', label: 'Bus Attendant' },
  { kind: 'support', label: 'Support Staff' },
];

const TEACHER_MENU: readonly PreviewMenuItem[] = [
  { key: 'today', label: 'Today', subtitle: 'Classes, attendance and notices', icon: 'home-outline', group: 'Teacher' },
  { key: 'diary', label: 'Diary', subtitle: 'Daily class log and syllabus progress', icon: 'journal-outline', group: 'Teacher' },
  { key: 'messages', label: 'Messages', subtitle: 'Parent chats and notices', icon: 'chatbubbles-outline', group: 'Teacher' },
  { key: 'classes', label: 'My Classes', subtitle: 'Assigned classes and sections', icon: 'people-outline', group: 'Teacher' },
  { key: 'students', label: 'Students', subtitle: 'Students in assigned classes', icon: 'people-outline', group: 'Teacher' },
  { key: 'attendance', label: 'Attendance', subtitle: 'Mark class attendance', icon: 'checkmark-done-outline', group: 'Teacher' },
  { key: 'homework', label: 'Homework', subtitle: 'Homework and submissions', icon: 'document-text-outline', group: 'Teacher' },
  { key: 'marks', label: 'Marks', subtitle: 'Enter and publish marks', icon: 'ribbon-outline', group: 'Teacher' },
  { key: 'syllabus', label: 'Syllabus', subtitle: 'Units, topics and progress', icon: 'book-outline', group: 'Teacher' },
  { key: 'timetable', label: 'Timetable', subtitle: 'Weekly class schedule', icon: 'calendar-outline', group: 'Teacher' },
  { key: 'notifications', label: 'Notifications', subtitle: 'School notices', icon: 'notifications-outline', group: 'Teacher' },
  { key: 'profile', label: 'Me', subtitle: 'Leave, duties, pay, scan attendance QR', icon: 'person-outline', group: 'Teacher' },
];

const DRIVER_MENU: readonly PreviewMenuItem[] = [
  {
    key: 'today',
    label: 'Today',
    subtitle: 'Route, stops and check-in',
    icon: 'home-outline',
    group: 'Driver',
  },
  {
    key: 'trip',
    label: 'Trip',
    subtitle: 'Start trip and share bus location',
    icon: 'bus-outline',
    group: 'Driver',
  },
  {
    key: 'vehicle-issues',
    label: 'Vehicle Issues',
    subtitle: 'Report a bus problem',
    icon: 'construct-outline',
    group: 'Driver',
  },
  {
    key: 'emergency',
    label: 'Emergency Contacts',
    subtitle: 'School and transport contacts',
    icon: 'call-outline',
    group: 'Driver',
  },
  {
    key: 'attendance',
    label: 'Attendance',
    subtitle: 'Scan Principal QR and history',
    icon: 'scan-outline',
    group: 'Driver',
  },
  {
    key: 'profile',
    label: 'Profile',
    subtitle: 'Pay and duties',
    icon: 'person-outline',
    group: 'Driver',
  },
];

const ATTENDANT_MENU: readonly PreviewMenuItem[] = [
  {
    key: 'bus-attendance',
    label: 'Bus Attendance',
    subtitle: 'Morning pickup and afternoon drop',
    icon: 'checkmark-circle-outline',
    group: 'Bus Attendant',
  },
  {
    key: 'my-bus',
    label: 'My Bus',
    subtitle: 'Bus, route, driver and trip',
    icon: 'bus-outline',
    group: 'Bus Attendant',
  },
  {
    key: 'students',
    label: 'Students',
    subtitle: 'Students on this bus, stop by stop',
    icon: 'people-outline',
    group: 'Bus Attendant',
  },
  {
    key: 'emergency',
    label: 'Emergency Contacts',
    subtitle: 'School and transport contacts',
    icon: 'call-outline',
    group: 'Bus Attendant',
  },
  {
    key: 'vehicle',
    label: 'Vehicle Issue',
    subtitle: 'Report a bus problem',
    icon: 'construct-outline',
    group: 'Bus Attendant',
  },
  {
    key: 'safety',
    label: 'Safety Report',
    subtitle: 'Report a safety issue',
    icon: 'shield-outline',
    group: 'Bus Attendant',
  },
  {
    key: 'leave',
    label: 'My Leave',
    subtitle: 'Apply and see approval',
    icon: 'calendar-outline',
    group: 'Bus Attendant',
  },
  {
    key: 'notices',
    label: 'Notices',
    subtitle: 'Messages from the school',
    icon: 'megaphone-outline',
    group: 'Bus Attendant',
  },
  {
    key: 'attendance',
    label: 'Scan Attendance QR',
    subtitle: 'Your own staff attendance',
    icon: 'scan-outline',
    group: 'Bus Attendant',
  },
  {
    key: 'profile',
    label: 'Profile',
    subtitle: 'My pay, password and sign out',
    icon: 'person-outline',
    group: 'Bus Attendant',
  },
];

const SUPPORT_MENU: readonly PreviewMenuItem[] = [
  {
    key: 'duties',
    label: "Today's Duties",
    subtitle: 'Start, done, problem, photo proof',
    icon: 'clipboard-outline',
    group: 'Support Staff',
  },
  {
    key: 'history',
    label: 'Duty History',
    subtitle: 'Past and coming duties',
    icon: 'time-outline',
    group: 'Support Staff',
  },
  {
    key: 'reports',
    label: 'Report a Problem',
    subtitle: 'Tell the school office',
    icon: 'flag-outline',
    group: 'Support Staff',
  },
  {
    key: 'attendance',
    label: 'Scan Attendance QR',
    subtitle: 'Scan Principal QR and history',
    icon: 'scan-outline',
    group: 'Support Staff',
  },
  {
    key: 'leave',
    label: 'My Leave',
    subtitle: 'Apply and see approval',
    icon: 'calendar-outline',
    group: 'Support Staff',
  },
  {
    key: 'notices',
    label: 'Notices',
    subtitle: 'Messages from the school',
    icon: 'megaphone-outline',
    group: 'Support Staff',
  },
  {
    key: 'pay',
    label: 'My Pay',
    subtitle: 'Your salary slips',
    icon: 'wallet-outline',
    group: 'Support Staff',
  },
  {
    key: 'profile',
    label: 'Profile',
    subtitle: 'Password and sign out',
    icon: 'person-outline',
    group: 'Support Staff',
  },
];

/** Menu a custom/office role sees: the admin registry filtered by its permissions. */
export function customPreviewMenu(
  permissions: unknown,
  target?: PreviewTarget,
): PreviewMenuItem[] {
  if (target && isFullAccessTarget(target)) {
    return ADMIN_MODULES.map((entry) => ({
      key: entry.key,
      label: entry.title,
      subtitle: entry.subtitle,
      icon: entry.icon,
      group: entry.group,
    }));
  }
  const extraKeys = target ? actionKeysFromRolePayload(target) : [];
  // Keep the original payload shape (array, object map, {allow:[...]})
  // intact for the permission engine; wrapping it in an array dropped
  // object shapes and emptied custom menus.
  const set = permissionSetOf({
    effective_permissions: permissions,
    permissions: extraKeys,
  } as AuthLike);
  return ADMIN_MODULES.filter(
    (entry) =>
      permissionSetAllows(set, entry.permission) ||
      (entry.permissionAlternatives ?? []).some((alt) => permissionSetAllows(set, alt)),
  ).map(
    (entry) => ({
      key: entry.key,
      label: entry.title,
      subtitle: entry.subtitle,
      icon: entry.icon,
      group: entry.group,
    }),
  );
}

export function previewMenuFor(target: PreviewTarget): PreviewMenuItem[] {
  switch (target.kind) {
    case 'teacher':
      return [...TEACHER_MENU];
    case 'driver':
      return [...DRIVER_MENU];
    case 'bus_attendant':
      return [...ATTENDANT_MENU];
    case 'support':
      return [...SUPPORT_MENU];
    case 'custom':
      return customPreviewMenu(target.permissions, target);
  }
}

/** Group preview items keeping registry group order, then first-seen order. */
export function groupPreviewMenu(
  items: readonly PreviewMenuItem[],
): { group: string; items: PreviewMenuItem[] }[] {
  const order = new Map<string, number>();
  ADMIN_GROUPS.forEach((group, index) => order.set(group, index));
  const groups = new Map<string, PreviewMenuItem[]>();
  for (const item of items) {
    const list = groups.get(item.group) ?? [];
    list.push(item);
    groups.set(item.group, list);
  }
  return [...groups.entries()]
    .sort((a, b) => (order.get(a[0]) ?? 99) - (order.get(b[0]) ?? 99))
    .map(([group, groupItems]) => ({ group, items: groupItems }));
}

/** Preview is read-only: no write action may run while it is active. */
export function previewAllowsWrite(preview: PreviewTarget | null): boolean {
  return preview === null;
}

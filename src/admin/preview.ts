import { ADMIN_GROUPS, ADMIN_MODULES, type AdminModule } from './modules';
import { permissionSetAllows, permissionSetOf, type AuthLike } from '@shared/auth/permissions';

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
  /** Permission payload for custom roles, in any shape /auth/me may send. */
  permissions?: unknown;
  roleCode?: string;
}

export const PREVIEW_TARGETS: readonly PreviewTarget[] = [
  { kind: 'teacher', label: 'Teacher' },
  { kind: 'driver', label: 'Driver' },
  { kind: 'bus_attendant', label: 'Bus Attendant' },
  { kind: 'support', label: 'Support Staff' },
];

const TEACHER_MENU: readonly PreviewMenuItem[] = [
  {
    key: 'today',
    label: 'Today',
    subtitle: 'Classes, attendance and notices',
    icon: 'home-outline',
    group: 'Teacher',
  },
  {
    key: 'attendance',
    label: 'Attendance',
    subtitle: 'Mark class attendance',
    icon: 'checkmark-done-outline',
    group: 'Teacher',
  },
  {
    key: 'classes',
    label: 'My Classes',
    subtitle: 'Students and subjects',
    icon: 'people-outline',
    group: 'Teacher',
  },
  {
    key: 'assignments',
    label: 'Assignments',
    subtitle: 'Homework and submissions',
    icon: 'document-text-outline',
    group: 'Teacher',
  },
  {
    key: 'diary',
    label: 'Daily Log',
    subtitle: 'What was taught, what is left',
    icon: 'journal-outline',
    group: 'Teacher',
  },
  {
    key: 'messages',
    label: 'Messages',
    subtitle: 'Class and parent chats',
    icon: 'chatbubbles-outline',
    group: 'Teacher',
  },
  {
    key: 'profile',
    label: 'Profile / My QR',
    subtitle: 'Pay, leave and staff QR',
    icon: 'person-outline',
    group: 'Teacher',
  },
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
    subtitle: 'Gate QR check-in and history',
    icon: 'scan-outline',
    group: 'Driver',
  },
  {
    key: 'profile',
    label: 'Profile / My QR',
    subtitle: 'Pay, duties and staff QR',
    icon: 'person-outline',
    group: 'Driver',
  },
];

const ATTENDANT_MENU: readonly PreviewMenuItem[] = [
  {
    key: 'my-bus',
    label: 'My Bus',
    subtitle: 'Bus, route and driver',
    icon: 'bus-outline',
    group: 'Bus Attendant',
  },
  {
    key: 'students',
    label: 'Students',
    subtitle: 'Students on this bus',
    icon: 'people-outline',
    group: 'Bus Attendant',
  },
  {
    key: 'boarding',
    label: 'Boarding',
    subtitle: 'Mark students on the bus',
    icon: 'log-in-outline',
    group: 'Bus Attendant',
  },
  {
    key: 'drop-off',
    label: 'Drop-off',
    subtitle: 'Mark students dropped',
    icon: 'log-out-outline',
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
    key: 'attendance',
    label: 'Attendance',
    subtitle: 'Gate QR check-in and history',
    icon: 'scan-outline',
    group: 'Bus Attendant',
  },
  {
    key: 'profile',
    label: 'Profile / My QR',
    subtitle: 'Pay, duties and staff QR',
    icon: 'person-outline',
    group: 'Bus Attendant',
  },
];

const SUPPORT_MENU: readonly PreviewMenuItem[] = [
  {
    key: 'duties',
    label: 'My Duties',
    subtitle: 'Duties for today',
    icon: 'clipboard-outline',
    group: 'Support Staff',
  },
  {
    key: 'tasks',
    label: 'Tasks',
    subtitle: 'Assigned work and status',
    icon: 'checkmark-circle-outline',
    group: 'Support Staff',
  },
  {
    key: 'reports',
    label: 'Reports',
    subtitle: 'Report a problem in school',
    icon: 'flag-outline',
    group: 'Support Staff',
  },
  {
    key: 'attendance',
    label: 'Attendance',
    subtitle: 'Gate QR check-in and history',
    icon: 'scan-outline',
    group: 'Support Staff',
  },
  {
    key: 'profile',
    label: 'Profile / QR',
    subtitle: 'Pay and staff QR',
    icon: 'person-outline',
    group: 'Support Staff',
  },
];

/** Menu a custom/office role sees: the admin registry filtered by its permissions. */
export function customPreviewMenu(permissions: unknown): PreviewMenuItem[] {
  const set = permissionSetOf({ effective_permissions: permissions } as AuthLike);
  return ADMIN_MODULES.filter((entry) => permissionSetAllows(set, entry.permission)).map(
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
      return customPreviewMenu(target.permissions);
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

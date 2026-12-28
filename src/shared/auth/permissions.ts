/**
 * Permission engine for the universal app.
 *
 * The backend is still settling the exact `/auth/me` shape, so every reader
 * here is defensive: `effective_permissions` may arrive as
 *   - string[]                          ['finance.view', 'students.view']
 *   - { key, scope, effect }[]          [{ key: 'finance.view', scope: 'school', effect: 'allow' }]
 *   - an object map                     { 'finance.view': true, 'staff.view': 'deny' }
 *   - { allow: [...], deny: [...] }
 * Deny always wins over allow. Unknown shapes grant nothing (fail closed).
 *
 * This module is pure (no React, no storage) so navigation filtering, deep
 * link guards and role preview all share one tested implementation.
 */

export interface AuthLike {
  id?: number | string;
  roles?: unknown;
  role?: unknown;
  primary_role?: unknown;
  effective_permissions?: unknown;
  effective_access?: unknown;
  permissions?: unknown;
  permission_keys?: unknown;
  channel?: unknown;
  app_channel?: unknown;
  access_channel?: unknown;
  modules?: unknown;
  enabled_modules?: unknown;
  module_entitlements?: unknown;
  designation?: unknown;
  employee?: unknown;
  institution?: unknown;
  institution_id?: number | string | null;
}

export const ADMIN_ROLE_CODES: readonly string[] = ['admin', 'super_admin'];

/** Normalize a role/permission code: ' Bus Attendant ' -> 'bus_attendant'. */
export function normalizeCode(value: unknown): string {
  if (typeof value !== 'string') return '';
  return value
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, '_');
}

function codeFromEntry(entry: unknown): string {
  if (typeof entry === 'string') return normalizeCode(entry);
  if (entry !== null && typeof entry === 'object' && !Array.isArray(entry)) {
    const record = entry as Record<string, unknown>;
    for (const field of ['code', 'key', 'name', 'role', 'permission', 'permission_key']) {
      const code = normalizeCode(record[field]);
      if (code) return code;
    }
  }
  return '';
}

/** Role codes from `roles` (strings or objects) plus singular role fields. */
export function roleCodesOf(user: AuthLike | null | undefined): string[] {
  if (!user) return [];
  const codes: string[] = [];
  const push = (code: string) => {
    if (code && !codes.includes(code)) codes.push(code);
  };
  if (Array.isArray(user.roles)) {
    for (const entry of user.roles) push(codeFromEntry(entry));
  } else {
    push(codeFromEntry(user.roles));
  }
  push(codeFromEntry(user.role));
  push(codeFromEntry(user.primary_role));
  return codes;
}

/** Strip the institution-defined prefix: 'custom_accountant' -> 'accountant'. */
export function bareRoleCode(code: string): string {
  return code.replace(/^custom_/, '');
}

export function hasAdminRole(user: AuthLike | null | undefined): boolean {
  return roleCodesOf(user).some((code) => ADMIN_ROLE_CODES.includes(bareRoleCode(code)));
}

export interface PermissionSet {
  allow: ReadonlySet<string>;
  deny: ReadonlySet<string>;
}

const DENY_WORDS = new Set([
  'deny',
  'denied',
  'revoke',
  'revoked',
  'block',
  'blocked',
  'false',
  'no',
  'off',
]);
const ALLOW_WORDS = new Set([
  'allow',
  'allowed',
  'grant',
  'granted',
  'true',
  'yes',
  'on',
  'full',
  'manage',
  'view',
  'edit',
]);

function effectOf(record: Record<string, unknown>): 'allow' | 'deny' {
  for (const field of ['effect', 'access', 'status', 'decision']) {
    const word = normalizeCode(record[field]);
    if (DENY_WORDS.has(word)) return 'deny';
    if (ALLOW_WORDS.has(word)) return 'allow';
  }
  for (const field of ['allowed', 'granted', 'enabled', 'has_access']) {
    if (record[field] === false) return 'deny';
    if (record[field] === true) return 'allow';
  }
  if (record.deny === true || record.denied === true) return 'deny';
  return 'allow';
}

function collectPermissions(
  input: unknown,
  allow: Set<string>,
  deny: Set<string>,
  depth: number,
): void {
  if (depth > 4 || input === null || input === undefined) return;

  if (typeof input === 'string') {
    for (const part of input.split(',')) {
      const key = normalizeCode(part);
      if (key) allow.add(key);
    }
    return;
  }

  if (Array.isArray(input)) {
    for (const entry of input) {
      if (Array.isArray(entry)) {
        collectPermissions(entry, allow, deny, depth + 1);
      } else if (typeof entry === 'string') {
        collectPermissions(entry, allow, deny, depth + 1);
      } else if (entry !== null && typeof entry === 'object') {
        const record = entry as Record<string, unknown>;
        const key = codeFromEntry(entry);
        if (!key) continue;
        (effectOf(record) === 'deny' ? deny : allow).add(key);
      }
    }
    return;
  }

  if (typeof input === 'object') {
    const record = input as Record<string, unknown>;
    // { allow: [...], deny: [...] } and nested { permissions: ... } wrappers.
    if (
      'allow' in record ||
      'deny' in record ||
      'permissions' in record ||
      'effective_permissions' in record
    ) {
      collectPermissions(record.allow, allow, deny, depth + 1);
      collectPermissions(record.permissions, allow, deny, depth + 1);
      collectPermissions(record.effective_permissions, allow, deny, depth + 1);
      const denyAllow = new Set<string>();
      collectPermissions(record.deny, denyAllow, deny, depth + 1);
      for (const key of denyAllow) deny.add(key);
      return;
    }
    // Object map: { 'finance.view': true | 'allow' | { effect: 'deny' } | ['school'] }
    for (const [rawKey, value] of Object.entries(record)) {
      const key = normalizeCode(rawKey);
      if (!key) continue;
      if (value === false || value === null) {
        deny.add(key);
      } else if (typeof value === 'string') {
        (DENY_WORDS.has(normalizeCode(value)) ? deny : allow).add(key);
      } else if (typeof value === 'object' && !Array.isArray(value)) {
        (effectOf(value as Record<string, unknown>) === 'deny' ? deny : allow).add(key);
      } else {
        allow.add(key);
      }
    }
  }
}

/** Normalized allow/deny sets from every permission field the API may send. */
export function permissionSetOf(user: AuthLike | null | undefined): PermissionSet {
  const allow = new Set<string>();
  const deny = new Set<string>();
  if (!user) return { allow, deny };
  collectPermissions(user.effective_permissions, allow, deny, 0);
  // Backend RBAC engine: action keys (students.view, finance.edit, ...)
  // live under effective_access.action_permissions. Deny overrides are
  // already applied server-side there; legacy deny words still win here.
  if (user.effective_access !== null && typeof user.effective_access === 'object') {
    const access = user.effective_access as Record<string, unknown>;
    collectPermissions(access.action_permissions, allow, deny, 0);
    collectPermissions(access.permissions, allow, deny, 0);
    collectPermissions(access.denied_action_keys, deny, deny, 0);
    collectPermissions(access.deniedActionKeys, deny, deny, 0);
  }
  collectPermissions(user.permissions, allow, deny, 0);
  collectPermissions(user.permission_keys, allow, deny, 0);
  return { allow, deny };
}

function matches(granted: string, wanted: string): boolean {
  if (granted === '*' || granted === wanted) return true;
  const [gModule, gAction] = granted.split('.');
  const [wModule, wAction] = wanted.split('.');
  if (!gModule || !wModule) return false;
  // Bare module grant ('finance') covers the whole module.
  if (gAction === undefined) return gModule === wModule;
  if (gModule !== wModule && gModule !== '*') return false;
  if (gAction === '*' || gAction === wAction) return true;
  // manage/admin/full imply every action in the module; edit implies view.
  if (gAction === 'manage' || gAction === 'admin' || gAction === 'full') return true;
  if (gAction === 'edit' && wAction === 'view') return true;
  return false;
}

export function permissionSetAllows(set: PermissionSet, key: string): boolean {
  const wanted = normalizeCode(key);
  if (!wanted) return false;
  for (const denied of set.deny) {
    if (matches(denied, wanted)) return false;
  }
  for (const granted of set.allow) {
    if (matches(granted, wanted)) return true;
  }
  return false;
}

/** Admin sees everything; everyone else needs an explicit grant. */
export function hasPermission(user: AuthLike | null | undefined, key: string): boolean {
  if (!user) return false;
  if (hasAdminRole(user)) return true;
  return permissionSetAllows(permissionSetOf(user), key);
}

export function hasAnyPermission(
  user: AuthLike | null | undefined,
  keys: readonly string[],
): boolean {
  return keys.some((key) => hasPermission(user, key));
}

/**
 * Channel the account may use. Only an explicit web-only marker blocks the
 * app; anything unknown stays allowed so existing accounts never lock out
 * because the backend started sending a new field.
 */
export function isMobileChannelAllowed(user: AuthLike | null | undefined): boolean {
  if (!user) return false;
  for (const field of [user.channel, user.app_channel, user.access_channel]) {
    const channel = normalizeCode(field);
    if (
      channel === 'web_only' ||
      channel === 'no_mobile' ||
      channel === 'mobile_disabled' ||
      channel === 'web'
    ) {
      return false;
    }
  }
  return true;
}

const MODULE_ALIASES: Record<string, string> = {
  fee: 'finance',
  fees: 'finance',
  student: 'students',
  student_management: 'students',
  people: 'staff',
  'people.students': 'students',
  'people.staff': 'staff',
  'people.guardians': 'students',
  hr: 'staff',
  employee: 'staff',
  employees: 'staff',
  bus: 'transport',
  chat: 'communication',
  academic: 'academics',
  report: 'reports',
  salary: 'payroll',
  fee_management: 'finance',
  fees_management: 'finance',
  student_academic: 'students',
  students_academic: 'students',
  daily_academic: 'academics',
  operations_communication: 'communication',
  staff_payroll: 'staff',
  reports_advanced: 'reports',
};

export function normalizeModuleKey(value: unknown): string {
  const code = normalizeCode(value);
  return MODULE_ALIASES[code] ?? code;
}

/**
 * Modules the school has bought, when the API says so. Returns null when the
 * payload carries no module information — absence must not hide menus the
 * backend would happily serve; the backend still enforces entitlement.
 */
export function enabledModulesOf(user: AuthLike | null | undefined): ReadonlySet<string> | null {
  if (!user) return null;
  const institution =
    user.institution !== null && typeof user.institution === 'object'
      ? (user.institution as Record<string, unknown>)
      : {};
  const access =
    user.effective_access !== null && typeof user.effective_access === 'object'
      ? (user.effective_access as Record<string, unknown>)
      : {};
  const sources = [
    access.enabled_modules,
    user.enabled_modules,
    user.module_entitlements,
    user.modules,
    institution.enabled_modules,
    institution.modules,
  ];
  for (const source of sources) {
    if (source === undefined || source === null) continue;
    const enabled = new Set<string>();
    if (Array.isArray(source)) {
      for (const entry of source) {
        if (typeof entry === 'string') {
          enabled.add(normalizeModuleKey(entry));
        } else if (entry !== null && typeof entry === 'object') {
          const record = entry as Record<string, unknown>;
          const key = normalizeModuleKey(record.key ?? record.module ?? record.code ?? record.name);
          if (!key) continue;
          const off =
            record.enabled === false ||
            DENY_WORDS.has(normalizeCode(record.status)) ||
            normalizeCode(record.status) === 'disabled' ||
            normalizeCode(record.status) === 'inactive';
          if (!off) enabled.add(key);
        }
      }
      return enabled;
    }
    if (typeof source === 'object') {
      for (const [rawKey, value] of Object.entries(source as Record<string, unknown>)) {
        if (value === false || value === null) continue;
        if (typeof value === 'string' && DENY_WORDS.has(normalizeCode(value))) continue;
        enabled.add(normalizeModuleKey(rawKey));
      }
      return enabled;
    }
  }
  return null;
}

/** Permission + bought-module gate for one menu entry / deep link. */
export function canAccessModule(
  user: AuthLike | null | undefined,
  module: {
    key: string;
    group?: string;
    permission: string;
    permissionAlternatives?: readonly string[];
  },
): boolean {
  if (!user) return false;
  if (
    !hasPermission(user, module.permission) &&
    !(module.permissionAlternatives ?? []).some((key) => hasPermission(user, key))
  ) {
    return false;
  }
  if (hasAdminRole(user)) return true;
  const enabled = enabledModulesOf(user);
  if (enabled === null) return true;
  const candidates = [
    normalizeModuleKey(module.key),
    normalizeModuleKey(module.group ?? ''),
    normalizeModuleKey(module.permission.split('.')[0] ?? ''),
  ];
  return candidates.some((candidate) => candidate && enabled.has(candidate));
}

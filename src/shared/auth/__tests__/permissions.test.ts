import {
  canAccessModule,
  enabledModulesOf,
  hasPermission,
  isMobileChannelAllowed,
  permissionSetAllows,
  permissionSetOf,
} from '../permissions';

describe('permission shapes', () => {
  it('reads an array of strings', () => {
    const user = {
      roles: ['accountant'],
      effective_permissions: ['finance.view', 'students.view'],
    };
    expect(hasPermission(user, 'finance.view')).toBe(true);
    expect(hasPermission(user, 'staff.view')).toBe(false);
  });

  it('reads {key, scope, effect} entries and deny wins', () => {
    const user = {
      roles: ['clerk'],
      effective_permissions: [
        { key: 'students.view', scope: 'school', effect: 'allow' },
        { key: 'finance.view', scope: 'school', effect: 'allow' },
        { key: 'finance.view', effect: 'deny' },
      ],
    };
    expect(hasPermission(user, 'students.view')).toBe(true);
    expect(hasPermission(user, 'finance.view')).toBe(false);
  });

  it('reads an object map', () => {
    const user = {
      roles: ['coordinator'],
      effective_permissions: {
        'academics.view': true,
        'payroll.view': 'deny',
        'reports.view': { effect: 'allow' },
      },
    };
    expect(hasPermission(user, 'academics.view')).toBe(true);
    expect(hasPermission(user, 'payroll.view')).toBe(false);
    expect(hasPermission(user, 'reports.view')).toBe(true);
  });

  it('reads allow/deny wrappers and wildcards', () => {
    const set = permissionSetOf({
      effective_permissions: { allow: ['finance.*'], deny: ['finance.collect'] },
    });
    expect(permissionSetAllows(set, 'finance.view')).toBe(true);
    expect(permissionSetAllows(set, 'finance.collect')).toBe(false);
    expect(
      permissionSetAllows(permissionSetOf({ effective_permissions: ['*'] }), 'anything.view'),
    ).toBe(true);
    expect(
      permissionSetAllows(permissionSetOf({ effective_permissions: ['finance'] }), 'finance.view'),
    ).toBe(true);
    expect(
      permissionSetAllows(
        permissionSetOf({ effective_permissions: ['finance.manage'] }),
        'finance.collect',
      ),
    ).toBe(true);
    expect(
      permissionSetAllows(
        permissionSetOf({ effective_permissions: ['finance.edit'] }),
        'finance.view',
      ),
    ).toBe(true);
  });

  it('grants nothing for unknown shapes (fail closed)', () => {
    expect(hasPermission({ roles: ['clerk'], effective_permissions: 42 }, 'finance.view')).toBe(
      false,
    );
    expect(hasPermission({ roles: ['clerk'] }, 'finance.view')).toBe(false);
    expect(hasPermission(null, 'finance.view')).toBe(false);
  });

  it('admin sees everything', () => {
    expect(hasPermission({ roles: ['admin'] }, 'finance.view')).toBe(true);
    expect(hasPermission({ roles: ['super_admin'], effective_permissions: [] }, 'staff.view')).toBe(
      true,
    );
  });
});

describe('channel and bought modules', () => {
  it('blocks only an explicit web-only channel', () => {
    expect(isMobileChannelAllowed({ channel: 'web' })).toBe(false);
    expect(isMobileChannelAllowed({ channel: 'web_only' })).toBe(false);
    expect(isMobileChannelAllowed({ channel: 'mobile' })).toBe(true);
    expect(isMobileChannelAllowed({ channel: 'both' })).toBe(true);
    expect(isMobileChannelAllowed({})).toBe(true);
  });

  it('absent module data does not hide menus; present data gates them', () => {
    const accountant = { roles: ['accountant'], effective_permissions: ['finance.view'] };
    expect(enabledModulesOf(accountant)).toBeNull();
    expect(
      canAccessModule(accountant, { key: 'dues', group: 'Finance', permission: 'finance.view' }),
    ).toBe(true);

    const noFinance = { ...accountant, enabled_modules: ['students', 'academics'] };
    expect(
      canAccessModule(noFinance, { key: 'dues', group: 'Finance', permission: 'finance.view' }),
    ).toBe(false);

    const withFees = { ...accountant, modules: [{ key: 'fees', enabled: true }] };
    expect(
      canAccessModule(withFees, { key: 'dues', group: 'Finance', permission: 'finance.view' }),
    ).toBe(true);
  });
});

import { groupPreviewMenu, previewAllowsWrite, previewMenuFor } from '../preview';
import { visibleModules } from '../modules';

describe('role preview menus', () => {
  it('shows the bus attendant dashboard menu', () => {
    const labels = previewMenuFor({
      kind: 'bus_attendant',
      label: 'Bus Attendant',
    }).map((i) => i.label);
    expect(labels).toEqual([
      'Bus Attendance',
      'My Bus',
      'Students',
      'Emergency Contacts',
      'Vehicle Issue',
      'Safety Report',
      'My Leave',
      'Notices',
      'Scan Attendance QR',
      'Profile',
    ]);
  });

  it('shows support and driver menus with the new screens', () => {
    const support = previewMenuFor({ kind: 'support', label: 'Support Staff' }).map(
      (i) => i.label,
    );
    expect(support).toEqual([
      "Today's Duties",
      'Duty History',
      'Report a Problem',
      'Scan Attendance QR',
      'My Leave',
      'Notices',
      'My Pay',
      'Profile',
    ]);
    // No office controls for support staff.
    for (const banned of ['Fee Dues', 'Staff', 'Payroll', 'Routes', 'Students']) {
      expect(support).not.toContain(banned);
    }
    const driver = previewMenuFor({ kind: 'driver', label: 'Driver' }).map((i) => i.label);
    expect(driver).toContain('Vehicle Issues');
    expect(driver).toContain('Emergency Contacts');
  });

  it('filters a custom role menu by its permissions in every shape', () => {
    const menu = previewMenuFor({
      kind: 'custom',
      label: 'Fee Officer',
      permissions: [{ key: 'finance.view', scope: 'school', effect: 'allow' }],
    });
    expect(menu.map((i) => i.label)).toEqual(['Fee Dues', 'Receipts', 'Finance Report']);
    expect(groupPreviewMenu(menu)[0]?.group).toBe('Finance');
  });

  it('institution admin preview shows the full menu, never empty', () => {
    for (const target of [
      {
        kind: 'custom' as const,
        label: 'Institution Admin',
        roleCode: 'admin',
        permissions: [],
      },
      {
        kind: 'custom' as const,
        label: 'Institution Admin',
        permissions: { all: true },
      },
      { kind: 'custom' as const, label: 'Admin', permissions: ['*'] },
    ]) {
      const menu = previewMenuFor(target);
      expect(menu.length).toBeGreaterThan(15);
      expect(menu.map((i) => i.label)).toContain('Fee Dues');
      expect(menu.map((i) => i.label)).toContain('Parents');
    }
  });

  it('custom preview reads permission_details and module_levels', () => {
    const byDetails = previewMenuFor({
      kind: 'custom',
      label: 'Accountant',
      permissions: [],
      permissionDetails: [{ module: 'finance', actions: ['view'], scope: 'entire_school' }],
    });
    expect(byDetails.map((i) => i.label)).toEqual(['Fee Dues', 'Receipts', 'Finance Report']);
    const byLevels = previewMenuFor({
      kind: 'custom',
      label: 'Transport In-charge',
      permissions: [],
      moduleLevels: { transport: 'manage', finance: 'off' },
    });
    expect(byLevels.map((i) => i.label)).toContain('Bus Live');
    expect(byLevels.map((i) => i.label)).not.toContain('Fee Dues');
  });

  it('teacher preview matches the teacher app and shows no admin entries', () => {
    const labels = previewMenuFor({ kind: 'teacher', label: 'Teacher' }).map((i) => i.label);
    expect(labels).toEqual([
      'Today',
      'Diary',
      'Messages',
      'My Classes',
      'Students',
      'Attendance',
      'Homework',
      'Marks',
      'Syllabus',
      'Timetable',
      'Notifications',
      'Me',
    ]);
    for (const forbidden of ['Fee Dues', 'Finance Report', 'Staff', 'Admission', 'Reports']) {
      expect(labels).not.toContain(forbidden);
    }
  });

  it('preview never allows writes', () => {
    expect(previewAllowsWrite({ kind: 'teacher', label: 'Teacher' })).toBe(false);
    expect(previewAllowsWrite(null)).toBe(true);
  });
});

describe('permission-filtered admin modules', () => {
  it('accountant sees finance modules only', () => {
    const keys = visibleModules({
      roles: ['accountant'],
      effective_permissions: ['finance.view'],
    }).map((m) => m.key);
    expect(keys).toEqual(['dues', 'receipts', 'report-finance']);
  });

  it('reads backend effective_access action keys and finance alternatives', () => {
    const keys = visibleModules({
      roles: ['accountant'],
      effective_access: {
        action_permissions: ['finance.edit'],
        enabled_modules: ['finance'],
      },
    }).map((m) => m.key);
    expect(keys).toEqual(['dues', 'receipts', 'report-finance']);
    const denied = visibleModules({
      roles: ['accountant'],
      effective_permissions: [{ key: 'finance.view', effect: 'deny' }],
      effective_access: { action_permissions: ['finance.view'] },
    }).map((m) => m.key);
    expect(denied).toEqual([]);
  });

  it('admin sees every module and office without permissions sees none', () => {
    expect(visibleModules({ roles: ['admin'] }).length).toBeGreaterThan(15);
    expect(visibleModules({ roles: ['clerk'], effective_permissions: [] })).toEqual([]);
  });
});

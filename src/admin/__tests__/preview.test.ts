import { groupPreviewMenu, previewAllowsWrite, previewMenuFor } from '../preview';
import { visibleModules } from '../modules';

describe('role preview menus', () => {
  it('shows the bus attendant dashboard menu', () => {
    const labels = previewMenuFor({ kind: 'bus_attendant', label: 'Bus Attendant' }).map(
      (i) => i.label,
    );
    expect(labels).toEqual([
      'My Bus',
      'Students',
      'Boarding',
      'Drop-off',
      'Safety Report',
      'Attendance',
      'Profile / My QR',
    ]);
  });

  it('shows support and driver menus with the new screens', () => {
    expect(
      previewMenuFor({ kind: 'support', label: 'Support Staff' }).map((i) => i.label),
    ).toContain('Tasks');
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

  it('admin sees every module and office without permissions sees none', () => {
    expect(visibleModules({ roles: ['admin'] }).length).toBeGreaterThan(15);
    expect(visibleModules({ roles: ['clerk'], effective_permissions: [] })).toEqual([]);
  });
});

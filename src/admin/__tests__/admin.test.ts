import { extractRows, formatMoney, pickNumber, pickText } from '../api';
import { ADMIN_GROUPS, ADMIN_MODULES, moduleByKey, modulesInGroup } from '../modules';

describe('admin api helpers', () => {
  it('extracts rows from bare arrays and nested envelopes', () => {
    expect(extractRows([{ id: 1 }])).toHaveLength(1);
    expect(extractRows({ pendingDues: [{ id: 2 }] })).toHaveLength(1);
    expect(extractRows({ data: [{ id: 3 }] })).toHaveLength(1);
    expect(extractRows(null)).toEqual([]);
    expect(extractRows({ nope: true })).toEqual([]);
  });

  it('picks text and numbers across wire shapes', () => {
    const row = { full_name: 'Aarav Sharma', balance: '1250' };
    expect(pickText(row, ['name', 'full_name'])).toBe('Aarav Sharma');
    expect(pickNumber(row, ['balance'])).toBe(1250);
    expect(formatMoney(1250)).toBe('₹1,250');
    expect(formatMoney(null)).toBe('—');
  });
});

describe('admin module registry', () => {
  it('covers the whole school with unique keys and permission keys', () => {
    const keys = ADMIN_MODULES.map((module) => module.key);
    expect(new Set(keys).size).toBe(keys.length);
    for (const module of ADMIN_MODULES) {
      expect(module.permission).toBeTruthy();
      expect(module.listPath).toBeTruthy();
    }
    expect(moduleByKey('students')?.title).toBe('Students');
    expect(moduleByKey('dues')?.listPath).toBe('/finance/reports');
    expect(moduleByKey('receipts')?.listPath).toBe('/fee-engine/receipts');
    expect(moduleByKey('report-finance')).toBeTruthy();
    expect(moduleByKey('vehicles')).toBeTruthy();
    expect(moduleByKey('drivers')).toBeTruthy();
    expect(moduleByKey('bus-live')).toBeTruthy();
    // No Settings in Admin app; RBAC narrowing comes later.
    expect(moduleByKey('settings')).toBeUndefined();
    expect(moduleByKey('roles')).toBeUndefined();
  });

  it('keeps one clean menu order: groups in sequence, no mixed Operations bucket', () => {
    expect(ADMIN_GROUPS).toEqual([
      'School',
      'Academics',
      'People',
      'Finance',
      'Transport',
      'Communication',
      'Reports',
    ]);
    const groupOrder = ADMIN_MODULES.map((module) => ADMIN_GROUPS.indexOf(module.group));
    expect(groupOrder).toEqual([...groupOrder].sort((a, b) => a - b));
    expect(modulesInGroup('Transport').map((module) => module.key)).toEqual([
      'transport',
      'vehicles',
      'drivers',
      'bus-live',
    ]);
    expect(modulesInGroup('Communication').map((module) => module.key)).toEqual([
      'chat',
      'notices',
    ]);
    expect(modulesInGroup('Academics')[1]?.key).toBe('attendance');
  });
});

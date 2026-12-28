import { extractRows, flattenDetailLines, formatMoney, pickNumber, pickText } from '../api';
import { ADMIN_GROUPS, ADMIN_MODULES, moduleByKey, modulesInGroup } from '../modules';

describe('admin api helpers', () => {
  it('extracts rows from bare arrays and nested envelopes', () => {
    expect(extractRows([{ id: 1 }])).toHaveLength(1);
    expect(extractRows({ pendingDues: [{ id: 2 }] })).toHaveLength(1);
    // Named collections and aggregate payloads: dues never shadowed.
    expect(extractRows({ classes: [{ id: 4 }] })).toHaveLength(1);
    expect(extractRows({ fees: [{ id: 5 }] })).toHaveLength(1);
    expect(extractRows({ receipts: [{ id: 6 }] })).toHaveLength(1);
    expect(
      extractRows({ rows: [{ feeHead: 'Tuition' }], pendingDues: [{ student_id: 7 }] }),
    ).toEqual([{ student_id: 7 }]);
    expect(extractRows({ feeCollection: [{ feeHead: 'Tuition' }], pendingDues: [] }, 'feeCollection')).toHaveLength(1);
    expect(extractRows({ locations: [{ route: 'Route 1' }] }, 'locations')).toHaveLength(1);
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

  it('flattens a nested student profile into readable lines', () => {
    const lines = flattenDetailLines({
      student: {
        id: 6,
        institution_id: 1,
        full_name: 'Anish Kumar',
        admission_no: 'DMPS-2026-0006',
        class_name: 'Class 1',
        section_name: 'A',
        roll_number: 3,
        guardian_name: 'Amitesh',
        parent_phone: '9162394827',
        fee_status_label: 'Clear',
      },
      guardians: [{ full_name: 'Amitesh', guardian_relation: 'Father', phone: '9162394827' }],
      feeSummary: { fees_pending: 0, combined_dues: 0 },
      combinedDues: 0,
      enrollments: [{ id: 1 }],
    });
    const text = lines.map((line) => `${line.label}: ${line.value}`).join('\n');
    expect(text).toContain('Name: Anish Kumar');
    expect(text).toContain('Admission No: DMPS-2026-0006');
    expect(text).toContain('Class: Class 1');
    expect(text).toContain('Guardian: Amitesh');
    expect(text).not.toContain('Institution Id');
    expect(flattenDetailLines(undefined)).toEqual([]);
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
    // Light endpoint, not the heavy /profile aggregate that timed out.
    expect(moduleByKey('students')?.detailPath).toBe('/students/:id');
    expect(moduleByKey('dues')?.listPath).toBe('/fee-engine/dues');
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

describe('student profile fallback lines', () => {
  it('builds readable lines from a plain list row when detail fetch fails', () => {
    const lines = flattenDetailLines({
      id: 7,
      full_name: 'priya',
      admission_no: 'DMPS-2026-0007',
      class_name: 'Class 1',
      section_name: 'A',
      status: 'active',
      fees_pending: '0',
      invoice_count: 0,
    });
    const text = lines.map((line) => `${line.label}: ${line.value}`).join('\n');
    expect(text).toContain('Name: priya');
    expect(text).toContain('Admission No: DMPS-2026-0007');
    expect(text).not.toContain('Invoice Count');
  });

  it('never shows raw technical fields in a profile', () => {
    const lines = flattenDetailLines({
      id: 7,
      student_id: 7,
      class_section_id: 3,
      guardian_user_id: 9,
      institution_id: 1,
      created_at: '2026-12-01T10:00:00Z',
      full_name: 'Priya Sharma',
      admission_no: 'DMPS-2026-0007',
      class_name: 'Class 1',
      section_name: 'A',
      fees_pending: 1500,
    });
    const text = lines.map((line) => `${line.label}: ${line.value}`).join('\n');
    expect(text).toContain('Name: Priya Sharma');
    expect(text).toContain('Fees Pending: ₹1,500');
    expect(text).not.toMatch(/student_id|class_section|guardian_user|institution|created/i);
  });
});

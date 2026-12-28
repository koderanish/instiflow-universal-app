import { flattenDetailLines, type AdminRecord } from '../api';
import { fetchCollectRows } from '../dues';
import { ADMIN_MODULES } from '../modules';
import { ADMIN_BUILD, ADMIN_PATHS, chatHref, moduleHref } from '../navigation';
import { previewMenuFor } from '../preview';
import { fetchClassSections, sectionIdOf } from '../sections';

describe('admin navigation hrefs (live bounce regression)', () => {
  it('every module shortcut is a plain path, no route groups', () => {
    for (const module of ADMIN_MODULES) {
      expect(moduleHref(module.key)).toBe(`/admin/module/${module.key}`);
    }
    for (const path of Object.values(ADMIN_PATHS)) {
      expect(path).not.toContain('(');
      expect(path.startsWith('/admin')).toBe(true);
    }
    expect(chatHref('12')).toBe('/admin/chat/12');
    expect(ADMIN_BUILD).toBeTruthy();
  });

  it('covers every previously dead shortcut key', () => {
    const keys = ADMIN_MODULES.map((m) => m.key);
    for (const key of [
      'leave', 'dues', 'receipts', 'parents', 'classes', 'attendance',
      'subjects', 'timetable', 'daily-log', 'staff', 'chat', 'notices', 'bus-live',
    ]) {
      expect(keys).toContain(key);
      expect(moduleHref(key)).toBe(`/admin/module/${key}`);
    }
  });
});

describe('collect rows source chain', () => {
  it('shows overdue dues without a status filter hiding them', async () => {
    const calls: string[] = [];
    const rows = await fetchCollectRows('', async (path) => {
      calls.push(path);
      return [
        { student_id: 6, student_name: 'Golu Singh', balance: 33840, status: 'overdue' },
        { student_id: 7, student_name: 'Priya Sharma', balance: 0, status: 'paid' },
      ] as AdminRecord[];
    });
    expect(calls).toEqual(['/fee-engine/dues']);
    expect(rows).toHaveLength(1);
    expect(rows[0]?.balance).toBe(33840);
  });

  it('falls back to legacy pending fees when dues answer empty', async () => {
    const rows = await fetchCollectRows('', async (path) => {
      if (path === '/fee-engine/dues') return [];
      return [
        { id: 41, student_id: 6, student_name: 'Golu Singh', amount: 33840, paid_amount: 0 },
      ] as AdminRecord[];
    });
    expect(rows).toHaveLength(1);
    expect(rows[0]?.balance).toBe(33840);
    expect((rows[0]?.items as AdminRecord[])[0]?.invoice_id).toBe(41);
  });
});

describe('admission sections fallback', () => {
  it('reads the section list when class sections answer empty', async () => {
    const calls: string[] = [];
    const rows = await fetchClassSections('1', async (path) => {
      calls.push(path);
      return [
        { id: 2, name: 'B', class_id: 1 },
        { id: 3, name: 'A', class_id: 2 },
      ] as AdminRecord[];
    });
    // One call only: first tap must not wait on a sequential chain.
    expect(calls).toEqual(['/sections']);
    expect(rows.map((r) => r.name)).toEqual(['B']);
    expect(sectionIdOf(rows[0] ?? {})).toBe('2');
    expect(sectionIdOf({ section_id: 9 })).toBe('9');
  });
});

describe('student profile clean lines (live regression)', () => {
  it('formats money and never shows technical labels or timestamps', () => {
    const lines = flattenDetailLines({
      full_name: 'Golu Singh',
      class_name: 'Class 1',
      section_name: 'B',
      guardian_name: 'Father Name',
      fee_status_label: '33840.00',
      fees_pending: '33840.00',
      created_at: '2026-12-01T10:00:00Z',
      updated_at: '2026-12-02T10:00:00Z',
      student_id: 6,
      class_section_id: 2,
      guardian_user_id: 9,
    });
    const text = lines.map((l) => `${l.label}: ${l.value}`).join('\n');
    expect(text).toContain('Fees Pending: ₹33,840');
    expect(text).not.toContain('Fee Status Label');
    expect(text).not.toContain('Created');
    expect(text).not.toContain('Updated');
    expect(text).not.toContain('33840.00');
    expect(text).not.toContain('student_id');
  });
});

describe('institution admin preview normalisation', () => {
  it('full menu for every role code and label shape', () => {
    for (const target of [
      { kind: 'custom' as const, label: 'Institution Admin', roleCode: 'institution_admin', permissions: [] },
      { kind: 'custom' as const, label: 'Institution Admin', roleCode: 'custom_institution_admin', permissions: [] },
      { kind: 'custom' as const, label: 'Institution Administrator', permissions: [] },
      { kind: 'custom' as const, label: 'Institution Admin (System)', permissions: [] },
    ]) {
      const menu = previewMenuFor(target);
      expect(menu.length).toBe(ADMIN_MODULES.length);
    }
  });

  it('custom menu keeps object-map and allow shapes, deny wins', () => {
    const byMap = previewMenuFor({
      kind: 'custom', label: 'Fee Officer',
      permissions: { 'finance.view': true },
    });
    expect(byMap.map((i) => i.label)).toContain('Fee Dues');
    const byAllow = previewMenuFor({
      kind: 'custom', label: 'Fee Officer',
      permissions: { allow: ['finance.view'], deny: ['finance.view'] },
    });
    expect(byAllow.map((i) => i.label)).not.toContain('Fee Dues');
    const byDetails = previewMenuFor({
      kind: 'custom', label: 'Fee Officer', permissions: [],
      permissionDetails: [{ module: 'fees', actions: ['finance.view'] }],
    });
    expect(byDetails.map((i) => i.label)).toContain('Fee Dues');
  });
});

import { humanizeValue, rowTitle } from '../format';

describe('module list human labels', () => {
  it('formats ISO dates and snake_case values', () => {
    expect(humanizeValue('2026-12-28T10:30:00.000Z')).toBe('28 Dec 2026');
    expect(humanizeValue('2026-12-28')).toBe('28 Dec 2026');
    expect(humanizeValue('casual_leave')).toBe('Casual Leave');
    expect(humanizeValue('pending')).toBe('pending');
  });

  it('titles staff and leave rows with real names', () => {
    expect(rowTitle({ first_name: 'Meera', last_name: 'Sharma' }, ['full_name', 'name'], 'Staff record')).toBe('Meera Sharma');
    expect(rowTitle({ employee: { first_name: 'Ravi', last_name: 'Kumar' } }, ['employee_name'], 'Leave record')).toBe('Ravi Kumar');
    expect(rowTitle({ applicant_name: 'Sunita Verma', leave_type: 'casual_leave' }, ['employee_name', 'applicant_name'], 'Leave record')).toBe('Sunita Verma');
    expect(rowTitle({}, ['full_name'], 'Staff record')).toBe('Staff record');
  });
});

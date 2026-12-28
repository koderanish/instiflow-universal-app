import { applyReview, countPending, daysInRange, filterByTab, formatDateRange, mapLeaveList, mapLeaveRequest, statusTone } from '../model';

const month = (m: number): string => ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][m - 1] ?? '';

describe('mapLeaveRequest', () => {
  it('maps the new contract', () => {
    expect(mapLeaveRequest({ id: 4, studentId: 9, studentName: 'Asha', className: '8-A', fromDate: '2026-10-03', toDate: '2026-10-05', reason: 'Fever', status: 'approved', remark: 'Get well' })).toEqual({
      id: 4,
      studentId: 9,
      studentName: 'Asha',
      className: '8-A',
      fromDate: '2026-10-03',
      toDate: '2026-10-05',
      reason: 'Fever',
      status: 'approved',
      remark: 'Get well',
    });
  });

  it('maps the legacy field names', () => {
    const mapped = mapLeaveRequest({ id: '7', student_id: 2, student_full_name: 'Ravi', class_name: '9-B', start_date: '2026-10-01T00:00:00.000Z', end_date: '2026-10-01T00:00:00.000Z', reason: '  ', status: 'PENDING', review_note: null });
    expect(mapped).toMatchObject({ id: 7, studentId: 2, studentName: 'Ravi', className: '9-B', reason: null, status: 'pending', remark: null });
  });

  it('defaults a missing end date to the start and unknown status to pending', () => {
    expect(mapLeaveRequest({ id: 1, start_date: '2026-10-02', status: 'weird' })).toMatchObject({ toDate: '2026-10-02', status: 'pending' });
  });

  it('drops rows without a usable id', () => {
    expect(mapLeaveRequest({ studentName: 'x' })).toBeNull();
    expect(mapLeaveRequest({ id: 'abc' })).toBeNull();
    expect(mapLeaveList(null)).toEqual([]);
    expect(mapLeaveList([{ id: 1 }, { nope: true }, 5])).toHaveLength(1);
  });
});

describe('tabs and counts', () => {
  const items = mapLeaveList([
    { id: 1, status: 'pending' },
    { id: 2, status: 'approved' },
    { id: 3, status: 'rejected' },
  ]);
  it('splits pending and reviewed', () => {
    expect(filterByTab(items, 'pending').map((i) => i.id)).toEqual([1]);
    expect(filterByTab(items, 'reviewed').map((i) => i.id)).toEqual([2, 3]);
    expect(countPending(items)).toBe(1);
    expect(countPending(undefined)).toBe(0);
  });
  it('maps status to tone', () => {
    expect(statusTone('pending')).toBe('warning');
    expect(statusTone('approved')).toBe('success');
    expect(statusTone('rejected')).toBe('danger');
  });
  it('applies a review without touching others', () => {
    const next = applyReview(items, 1, 'rejected', 'No');
    expect(next[0]).toMatchObject({ status: 'rejected', remark: 'No' });
    expect(next[1]).toBe(items[1]);
    expect(applyReview(items, 2, 'rejected', null)[1]?.remark).toBeNull();
  });
});

describe('date range', () => {
  it('formats single, same-month and cross-month ranges', () => {
    expect(formatDateRange('2026-10-03', '2026-10-03', month)).toBe('3 Oct');
    expect(formatDateRange('2026-10-03', '2026-10-05', month)).toBe('3–5 Oct');
    expect(formatDateRange('2026-09-30T00:00:00Z', '2026-10-02', month)).toBe('30 Sep – 2 Oct');
    expect(formatDateRange('', '', month)).toBe('');
  });
  it('counts inclusive days', () => {
    expect(daysInRange('2026-10-03', '2026-10-05')).toBe(3);
    expect(daysInRange('2026-10-03', '2026-10-03')).toBe(1);
    expect(daysInRange('x', 'y')).toBe(1);
  });
});

import { leaveTypeLabel, mapMyLeaveList } from '../model';

describe('my leave', () => {
  it('maps staff leave rows and drops other staff members’ rows', () => {
    const rows = mapMyLeaveList(
      [
        { id: 1, leave_type: 'casual_leave', start_date: '2026-12-30', end_date: '2026-12-31', reason: 'Family work', status: 'pending', user_id: 7 },
        { id: 2, leave_type: 'sick_leave', start_date: '2026-12-20', end_date: '2026-12-20', status: 'approved', employee_id: 99 },
        { id: 3, start_date: '2026-12-10', status: 'rejected', review_note: 'Exam week' },
      ],
      [7, 21],
    );
    expect(rows.map((r) => r.id)).toEqual([1, 3]);
    expect(rows[0]).toMatchObject({ leaveType: 'casual_leave', status: 'pending' });
    expect(rows[1]?.remark).toBe('Exam week');
  });

  it('humanises leave type codes', () => {
    expect(leaveTypeLabel('casual_leave')).toBe('Casual leave');
    expect(leaveTypeLabel('staff')).toBeNull();
    expect(leaveTypeLabel(null)).toBeNull();
  });
});

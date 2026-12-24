import type { AttendanceRecord } from '@teacher/api/services/attendance.service';
import { clearSavedAttendance, hasSeenLegend, markLegendSeen, recallClass, rememberClass } from '../saved';
import {
  compactStatuses,
  countStatuses,
  formatClock,
  fromISODate,
  isFutureISODate,
  nextAttendanceStatus,
  rowsToSave,
  sameStatuses,
  savedInfo,
  shiftISODate,
  statusesFromRecords,
  statusIndex,
  toISODate,
} from '../status';

describe('attendance status', () => {
  it('cycles present -> absent -> late -> present', () => {
    expect(nextAttendanceStatus('present')).toBe('absent');
    expect(nextAttendanceStatus('absent')).toBe('late');
    expect(nextAttendanceStatus('late')).toBe('present');
    expect(statusIndex('late')).toBe(2);
  });

  it('counts everyone without an entry as present', () => {
    expect(countStatuses([1, 2, 3, 4], { 2: 'absent', 3: 'late', 99: 'absent' })).toEqual({ present: 2, absent: 1, late: 1 });
    expect(countStatuses([], {})).toEqual({ present: 0, absent: 0, late: 0 });
  });

  it('compares and compacts maps treating missing as present', () => {
    expect(sameStatuses([1, 2], { 1: 'present' }, {})).toBe(true);
    expect(sameStatuses([1, 2], { 1: 'absent' }, {})).toBe(false);
    expect(compactStatuses([1, 2, 3], { 1: 'present', 2: 'absent' })).toEqual({ 2: 'absent' });
  });

  it('works with dates', () => {
    expect(toISODate(new Date(2026, 0, 5))).toBe('2026-01-05');
    expect(toISODate(fromISODate('2026-03-31'))).toBe('2026-03-31');
    expect(shiftISODate('2026-03-01', -1)).toBe('2026-02-28');
    expect(shiftISODate('2026-12-31', 1)).toBe('2027-01-01');
    expect(isFutureISODate('2026-10-04', '2026-10-03')).toBe(true);
    expect(isFutureISODate('2026-10-03', '2026-10-03')).toBe(false);
  });

  it('formats a clock time', () => {
    expect(formatClock(new Date(2026, 0, 1, 9, 5))).toBe('09:05');
    expect(formatClock(new Date(2026, 0, 1, 14, 30))).toBe('14:30');
  });

  it('remembers the last class and the tip, and forgets both on sign-out', () => {
    clearSavedAttendance();
    expect(recallClass()).toBeNull();
    rememberClass(7);
    markLegendSeen();
    expect(recallClass()).toBe(7);
    expect(hasSeenLegend()).toBe(true);
    clearSavedAttendance();
    expect(recallClass()).toBeNull();
    expect(hasSeenLegend()).toBe(false);
  });
});

const record = (student_id: number, status: string, extra: Partial<AttendanceRecord> = {}): AttendanceRecord => ({
  id: student_id,
  student_id,
  class_id: 1,
  attendance_date: '2026-10-03',
  status,
  ...extra,
});

describe('attendance from the server', () => {
  it('maps saved rows to statuses and skips ones the roll call cannot show', () => {
    expect(statusesFromRecords([record(1, 'absent'), record(2, 'present'), record(3, 'leave'), record(4, 'late')])).toEqual({ 1: 'absent', 2: 'present', 4: 'late' });
  });

  it('knows when a day is saved and when', () => {
    expect(savedInfo([])).toBeNull();
    expect(savedInfo([record(1, 'present')])).toEqual({ time: null });
    // 04:00 UTC is 09:30 IST.
    expect(savedInfo([record(1, 'present', { created_at: '2026-10-03T03:00:00Z' }), record(2, 'absent', { updated_at: '2026-10-03T04:00:00Z' })])).toEqual({ time: '09:30' });
  });

  it('sends the whole roster when nothing is saved yet', () => {
    expect(rowsToSave([1, 2], { 2: 'absent' }, [])).toEqual([
      { student_id: 1, status: 'present' },
      { student_id: 2, status: 'absent' },
    ]);
  });

  it('sends only changed students, and students with no saved row, for a saved day', () => {
    const saved = [record(1, 'present'), record(2, 'absent'), record(3, 'late')];
    expect(rowsToSave([1, 2, 3], { 1: 'present', 2: 'absent', 3: 'late' }, saved)).toEqual([]);
    expect(rowsToSave([1, 2, 3], { 2: 'late', 3: 'late' }, saved)).toEqual([{ student_id: 2, status: 'late' }]);
    expect(rowsToSave([1, 2, 3, 4], { 2: 'absent', 3: 'late' }, saved)).toEqual([{ student_id: 4, status: 'present' }]);
  });

  it('leaves students on leave alone unless the teacher touched them', () => {
    const saved = [record(1, 'leave')];
    expect(rowsToSave([1], {}, saved)).toEqual([]);
    expect(rowsToSave([1], { 1: 'absent' }, saved)).toEqual([{ student_id: 1, status: 'absent' }]);
  });
});

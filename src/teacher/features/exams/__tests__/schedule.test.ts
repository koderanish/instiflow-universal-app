import { formatClock, formatTimeRange, groupByDay, mapExamSchedule, toClock } from '../schedule';

describe('mapExamSchedule', () => {
  it('maps the camelCase contract', () => {
    const [slot] = mapExamSchedule([{ id: '7', subject: 'Maths', className: '8-A', examDate: '2026-10-12', startTime: '09:00', endTime: '11:00', venue: 'Hall 2' }]);
    expect(slot).toEqual({ id: '7', subject: 'Maths', className: '8-A', date: '2026-10-12', startTime: '09:00', endTime: '11:00', venue: 'Hall 2' });
  });

  it('maps snake_case rows with long timestamps', () => {
    const [slot] = mapExamSchedule([{ id: 3, subject_name: 'Science', class_name: '9-B', exam_date: '2026-10-13T00:00:00.000Z', start_time: '9:30:00', end_time: null, venue: '  ' }]);
    expect(slot).toMatchObject({ id: '3', subject: 'Science', className: '9-B', date: '2026-10-13', startTime: '09:30', endTime: null, venue: null });
  });

  it('accepts a wrapped object and drops rows without a subject', () => {
    expect(mapExamSchedule({ subjectSchedules: [{ subject: 'Hindi' }, { venue: 'x' }, 'junk'] })).toHaveLength(1);
    expect(mapExamSchedule({ schedules: [{ subject: 'Art' }] })).toHaveLength(1);
  });

  it('returns an empty list for unusable payloads', () => {
    expect(mapExamSchedule(null)).toEqual([]);
    expect(mapExamSchedule('nope')).toEqual([]);
    expect(mapExamSchedule({})).toEqual([]);
  });
});

describe('clock helpers', () => {
  it('normalises times', () => {
    expect(toClock('9:05:00')).toBe('09:05');
    expect(toClock('24:00')).toBeNull();
    expect(toClock('soon')).toBeNull();
    expect(toClock(null)).toBeNull();
  });

  it('formats 12-hour clocks', () => {
    expect(formatClock('00:15')).toBe('12:15 AM');
    expect(formatClock('12:00')).toBe('12:00 PM');
    expect(formatClock('14:30')).toBe('2:30 PM');
    expect(formatClock(null)).toBeNull();
  });

  it('formats ranges with whichever ends exist', () => {
    expect(formatTimeRange({ startTime: '09:00', endTime: '11:00' })).toBe('9:00 AM - 11:00 AM');
    expect(formatTimeRange({ startTime: '09:00', endTime: null })).toBe('9:00 AM');
    expect(formatTimeRange({ startTime: null, endTime: null })).toBeNull();
  });
});

describe('groupByDay', () => {
  const slot = (subject: string, date: string | null, startTime: string | null) => ({ id: subject, subject, className: null, date, startTime, endTime: null, venue: null });

  it('orders days ascending with undated last and slots by start time', () => {
    const days = groupByDay([slot('C', null, null), slot('B', '2026-10-13', '10:00'), slot('A2', '2026-10-12', '13:00'), slot('A1', '2026-10-12', '09:00')]);
    expect(days.map((d) => d.date)).toEqual(['2026-10-12', '2026-10-13', null]);
    expect(days[0]?.slots.map((s) => s.subject)).toEqual(['A1', 'A2']);
  });

  it('returns nothing for no slots', () => {
    expect(groupByDay([])).toEqual([]);
  });
});

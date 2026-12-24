import { mapHistoryRecords, monthOf, monthRange, sameMonth, shiftMonth, summarizeByDay, toDay, validDayParam } from '../history';

describe('mapHistoryRecords', () => {
  it('reads attendance_date and date, trims the time part and lowercases status', () => {
    expect(
      mapHistoryRecords([
        { attendance_date: '2026-10-03T00:00:00.000Z', status: 'Present' },
        { date: '2026-10-02', status: ' absent ' },
        { attendance_date: null, status: 'present' },
        'junk',
      ]),
    ).toEqual([
      { date: '2026-10-03', status: 'present' },
      { date: '2026-10-02', status: 'absent' },
    ]);
  });

  it('returns nothing for a non-array', () => {
    expect(mapHistoryRecords({ rows: [] })).toEqual([]);
    expect(mapHistoryRecords(null)).toEqual([]);
  });
});

describe('summarizeByDay', () => {
  it('counts statuses per day, newest first, and puts unknown statuses in other', () => {
    const days = summarizeByDay([
      { date: '2026-10-01', status: 'present' },
      { date: '2026-10-02', status: 'present' },
      { date: '2026-10-02', status: 'absent' },
      { date: '2026-10-02', status: 'late' },
      { date: '2026-10-02', status: 'leave' },
    ]);
    expect(days.map((d) => d.date)).toEqual(['2026-10-02', '2026-10-01']);
    expect(days[0]).toEqual({ date: '2026-10-02', present: 1, absent: 1, late: 1, other: 1, total: 4 });
  });

  it('is empty for no records', () => {
    expect(summarizeByDay([])).toEqual([]);
  });
});

describe('months', () => {
  it('computes the range, including leap Februaries', () => {
    expect(monthRange({ year: 2026, month: 10 })).toEqual({ from: '2026-10-01', to: '2026-10-31' });
    expect(monthRange({ year: 2028, month: 2 })).toEqual({ from: '2028-02-01', to: '2028-02-29' });
  });

  it('shifts across year boundaries', () => {
    expect(shiftMonth({ year: 2026, month: 1 }, -1)).toEqual({ year: 2025, month: 12 });
    expect(shiftMonth({ year: 2026, month: 12 }, 1)).toEqual({ year: 2027, month: 1 });
    expect(shiftMonth({ year: 2026, month: 5 }, 0)).toEqual({ year: 2026, month: 5 });
  });

  it('compares months', () => {
    expect(sameMonth(monthOf(new Date(2026, 9, 3)), { year: 2026, month: 10 })).toBe(true);
    expect(sameMonth({ year: 2026, month: 9 }, { year: 2026, month: 10 })).toBe(false);
  });
});

describe('day params', () => {
  it('accepts real dates only', () => {
    expect(validDayParam('2026-10-03')).toBe('2026-10-03');
    expect(validDayParam('2026-02-30')).toBeNull();
    expect(validDayParam('2026-10-03T00:00:00Z')).toBeNull();
    expect(validDayParam(undefined)).toBeNull();
    expect(toDay('nope')).toBeNull();
  });
});

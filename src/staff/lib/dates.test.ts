import { firstName, formatClock, monthGrid, monthLabel, shiftMonth } from './dates';

describe('monthGrid', () => {
  it('starts October 2026 on a Thursday: three blanks in a Monday-first week', () => {
    const cells = monthGrid('2026-10');
    expect(cells.slice(0, 4).map((c) => c?.day ?? null)).toEqual([null, null, null, 1]);
    expect(cells.length).toBe(3 + 31);
  });

  it('has no blanks when the month starts on a Monday', () => {
    expect(monthGrid('2026-06')[0]?.day).toBe(1);
  });
});

describe('shiftMonth', () => {
  it('rolls over the year', () => {
    expect(shiftMonth('2026-12', 1)).toBe('2027-01');
    expect(shiftMonth('2026-01', -1)).toBe('2025-12');
  });
});

describe('labels', () => {
  it('formats the month', () => expect(monthLabel('2026-10')).toBe('October 2026'));
  it('formats a clock', () => {
    expect(formatClock('07:12')).toBe('7:12 AM');
    expect(formatClock('13:05')).toBe('1:05 PM');
    expect(formatClock('00:30')).toBe('12:30 AM');
    expect(formatClock(null)).toBe('');
  });
  it('takes the first name', () => expect(firstName('Ramesh Kumar')).toBe('Ramesh'));
});

import { clockIST, daysBetweenISO, nowIST, todayIST } from '../date-ist';

describe('IST dates', () => {
  it('rolls to the next IST day at 18:30 UTC', () => {
    expect(todayIST(new Date('2026-10-03T18:29:59Z'))).toBe('2026-10-03');
    expect(todayIST(new Date('2026-10-03T18:30:00Z'))).toBe('2026-10-04');
  });

  it('matches the IST day around midnight', () => {
    // 00:00 IST on the 4th is 18:30 UTC on the 3rd; 05:29 IST is still the 4th.
    expect(todayIST(new Date('2026-10-04T00:00:00Z'))).toBe('2026-10-04');
    expect(todayIST(new Date('2026-10-03T23:59:00Z'))).toBe('2026-10-04');
    expect(todayIST(new Date('2026-10-03T12:00:00Z'))).toBe('2026-10-03');
  });

  it('crosses month and year boundaries', () => {
    expect(todayIST(new Date('2026-12-31T20:00:00Z'))).toBe('2027-01-01');
    expect(todayIST(new Date('2028-02-28T19:00:00Z'))).toBe('2028-02-29');
  });

  it('reports IST parts and clock', () => {
    expect(nowIST(new Date('2026-10-03T18:30:00Z'))).toEqual({ year: 2026, month: 10, day: 4, hour: 0, minute: 0, weekday: 0 });
    expect(clockIST(new Date('2026-10-03T18:35:00Z'))).toBe('00:05');
    expect(clockIST(new Date('2026-10-03T07:45:00Z'))).toBe('13:15');
  });

  it('counts days between ISO dates', () => {
    expect(daysBetweenISO('2026-10-03', '2026-10-03')).toBe(0);
    expect(daysBetweenISO('2026-10-02', '2026-10-03')).toBe(1);
    expect(daysBetweenISO('2026-12-31', '2027-01-02')).toBe(2);
  });
});

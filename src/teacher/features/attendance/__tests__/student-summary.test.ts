import { dayTone, formatPercent, lastDays, mapAttendanceSummary, percentTone } from '../student-summary';

describe('mapAttendanceSummary', () => {
  it('maps the contract', () => {
    const s = mapAttendanceSummary({ present: 80, absent: 5, late: 5, total: 90, percent: 88.9, recent: [{ date: '2026-10-02', status: 'present' }, { date: '2026-10-01', status: 'x' }] });
    expect(s).toMatchObject({ present: 80, absent: 5, late: 5, total: 90, percent: 89 });
    expect(s.recent).toEqual([{ date: '2026-10-02', status: 'present' }]);
  });
  it('keeps percent null-safe and derives it when missing', () => {
    expect(mapAttendanceSummary({ present: 0, absent: 0, late: 0, total: 0, percent: null, recent: [] }).percent).toBeNull();
    expect(mapAttendanceSummary({ present: 8, absent: 2, late: 0, total: 10 }).percent).toBe(80);
  });
  it('survives garbage', () => {
    expect(mapAttendanceSummary(null)).toEqual({ present: 0, absent: 0, late: 0, total: 0, percent: null, recent: [] });
  });
});

describe('formatting helpers', () => {
  it('formats percent', () => {
    expect(formatPercent(null)).toBe('—');
    expect(formatPercent(91.4)).toBe('91%');
    expect(formatPercent(140)).toBe('100%');
  });
  it('maps tones', () => {
    expect(percentTone(null)).toBe('neutral');
    expect(percentTone(90)).toBe('success');
    expect(percentTone(75)).toBe('warning');
    expect(percentTone(40)).toBe('danger');
    expect(dayTone('late')).toBe('warning');
    expect(dayTone('absent')).toBe('danger');
  });
  it('takes the last days oldest first', () => {
    const recent = [
      { date: '2026-10-03', status: 'present' as const },
      { date: '2026-10-01', status: 'absent' as const },
      { date: '2026-10-02', status: 'late' as const },
    ];
    expect(lastDays(recent, 2).map((d) => d.date)).toEqual(['2026-10-02', '2026-10-03']);
  });
});

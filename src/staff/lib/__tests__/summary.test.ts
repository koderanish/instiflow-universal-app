import { summarize } from '../summary';

describe('staff attendance summary', () => {
  it('counts present, late, and absent days while excluding on_leave from absent', () => {
    const result = summarize([
      { date: '2026-12-01', status: 'present', check_in: '08:00', check_out: '15:00' },
      { date: '2026-12-02', status: 'present', check_in: '08:02', check_out: '15:00' },
      { date: '2026-12-03', status: 'late', check_in: '08:45', check_out: '15:00' },
      { date: '2026-12-04', status: 'absent', check_in: null, check_out: null },
      { date: '2026-12-05', status: 'on_leave', check_in: null, check_out: null },
    ]);
    expect(result).toEqual({ present: 2, late: 1, absent: 1 });
  });

  it('returns zeroes for an empty month', () => {
    expect(summarize([])).toEqual({ present: 0, late: 0, absent: 0 });
  });
});

import { isValidYmd, leaveRangeError, todayYmd } from '../leave-dates';

describe('leave dates', () => {
  it('accepts real dates only', () => {
    expect(isValidYmd('2026-12-29')).toBe(true);
    expect(isValidYmd('2026-02-30')).toBe(false);
    expect(isValidYmd('29-12-2026')).toBe(false);
    expect(isValidYmd('')).toBe(false);
  });

  it('checks the range', () => {
    expect(leaveRangeError('2026-12-29', '2026-12-29')).toBeNull();
    expect(leaveRangeError('2026-12-29', '2027-01-02')).toBeNull();
    expect(leaveRangeError('2026-12-29', '2026-12-28')).toContain('before');
    expect(leaveRangeError('soon', '2026-12-29')).toContain('first day');
  });

  it('formats today as YYYY-MM-DD', () => {
    expect(todayYmd(new Date(2026, 11, 29))).toBe('2026-12-29');
  });
});

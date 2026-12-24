import { isTabReleased } from '../release-groups';

describe('isTabReleased', () => {
  it('shows everything while states load (backend enforces)', () => {
    expect(isTabReleased('diary', null)).toBe(true);
    expect(isTabReleased('messages', null)).toBe(true);
  });

  it('hides unreleased tabs, keeps core tabs', () => {
    const released = new Set(['foundation', 'staff_payroll']);
    expect(isTabReleased('index', released)).toBe(true);
    expect(isTabReleased('profile', released)).toBe(true);
    expect(isTabReleased('diary', released)).toBe(false);
    expect(isTabReleased('messages', released)).toBe(false);
  });

  it('shows tabs once their group releases', () => {
    const released = new Set(['foundation', 'daily_academic', 'operations_communication']);
    expect(isTabReleased('diary', released)).toBe(true);
    expect(isTabReleased('messages', released)).toBe(true);
  });
});

import { formatShortDate, formatTimeAgo } from '../format';

describe('formatShortDate', () => {
  it('returns null for empty or invalid input', () => {
    expect(formatShortDate(null)).toBeNull();
    expect(formatShortDate(undefined)).toBeNull();
    expect(formatShortDate('')).toBeNull();
    expect(formatShortDate('not-a-date')).toBeNull();
  });

  it('includes day, short month and year for a valid ISO date', () => {
    const text = formatShortDate('2026-09-09T12:00:00Z') ?? '';
    expect(text).toMatch(/2026/);
    expect(text).toMatch(/Sep/);
    expect(text).toMatch(/\b(9|10)\b/);
  });
});

describe('formatTimeAgo', () => {
  const NOW = new Date('2026-09-10T12:00:00Z');
  const ago = (ms: number) => new Date(NOW.getTime() - ms).toISOString();

  beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(NOW);
  });
  afterEach(() => {
    jest.useRealTimers();
  });

  it('is empty for missing or invalid input', () => {
    expect(formatTimeAgo(null)).toBe('');
    expect(formatTimeAgo('garbage')).toBe('');
  });

  it('buckets into just now, minutes, hours and days', () => {
    expect(formatTimeAgo(ago(30_000))).toBe('just now');
    expect(formatTimeAgo(ago(5 * 60_000))).toBe('5m ago');
    expect(formatTimeAgo(ago(59 * 60_000))).toBe('59m ago');
    expect(formatTimeAgo(ago(3 * 3_600_000))).toBe('3h ago');
    expect(formatTimeAgo(ago(2 * 86_400_000))).toBe('2d ago');
  });

  it('falls back to a short date after a week', () => {
    const text = formatTimeAgo(ago(10 * 86_400_000));
    expect(text).toMatch(/Aug|Sep/);
    expect(text).toMatch(/2026/);
  });
});

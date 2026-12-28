import { dateLocaleTag, formatLocaleDate, formatRoles, getFirstName, getInitials, getTimeOfDayGreeting, humanizeCode } from '../format';

describe('format utils', () => {
  it('extracts the first name', () => {
    expect(getFirstName('Anita Desai')).toBe('Anita');
    expect(getFirstName('Madhav')).toBe('Madhav');
  });

  it('greets by time of day', () => {
    expect(getTimeOfDayGreeting(new Date(2026, 0, 1, 8, 0, 0))).toBe('Good morning');
    expect(getTimeOfDayGreeting(new Date(2026, 0, 1, 13, 0, 0))).toBe('Good afternoon');
    expect(getTimeOfDayGreeting(new Date(2026, 0, 1, 20, 0, 0))).toBe('Good evening');
  });

  it('builds initials from real names', () => {
    expect(getInitials('Anita Desai')).toBe('AD');
    expect(getInitials('Madhav')).toBe('M');
    expect(getInitials('  ')).toBe('?');
  });

  it('formats backend roles for display', () => {
    expect(formatRoles(['teacher'])).toBe('teacher');
    expect(formatRoles(['custom_class_teacher'])).toBe('class teacher');
  });

  it('formats dates in the app language, not the phone language', () => {
    expect(dateLocaleTag('en')).toBe('en-GB');
    expect(dateLocaleTag('hi')).toBe('hi-IN');
    const saturday = new Date(2026, 9, 3, 12);
    expect(formatLocaleDate(saturday, 'en', { weekday: 'long' })).toBe('Saturday');
    expect(formatLocaleDate(saturday, 'hi', { weekday: 'long' })).not.toBe('Saturday');
  });
});

describe('humanizeCode', () => {
  it('turns backend codes into human labels', () => {
    expect(humanizeCode('on_leave')).toBe('On leave');
    expect(humanizeCode('ACTIVE')).toBe('Active');
    expect(humanizeCode('class-teacher')).toBe('Class teacher');
    expect(humanizeCode(null)).toBe('');
    expect(humanizeCode('  ')).toBe('');
  });
});

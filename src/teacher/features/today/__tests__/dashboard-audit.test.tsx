import { fireEvent, render } from '@testing-library/react-native';
import React from 'react';
import { StyleSheet } from 'react-native';

import { ApiClient, type SessionTokenProvider } from '@teacher/api/client';
import type { TimetablePeriod, TimetableSlot } from '@teacher/api/services/timetable.service';
import { fromInstitution, isHexColour, isUsableLogo } from '@teacher/branding/rules';
import { ClassTimeline, type TimelineEntry } from '@teacher/components/today/today-sections';
import {
  buildDayPeriods,
  classLabel,
  findClassForSlot,
  minutesOf,
  parseMinutes,
  periodState,
  pickUpNext,
  roomLabel,
  weekdayKey,
} from '@teacher/features/today/plan';
import type { SchoolClass } from '@teacher/types/models';
import { todayIST } from '@teacher/utils/date-ist';
import { getAvailableRoles } from '@shared/auth/roles';
import type { AuthUser } from '@teacher/types/auth';

// --- Black-box screen mocks ---
const mockPush = jest.fn();
const mockBack = jest.fn();
const mockReplace = jest.fn();

jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush, back: mockBack, replace: mockReplace }),
}));

let mockNow = new Date(Date.UTC(2026, 3, 13, 3, 45, 0)); // Mon Apr 13, 2026 09:15 IST
jest.mock('@teacher/features/today/use-now', () => ({
  useNow: () => mockNow,
}));

type MockQuery<T> = {
  data: T | undefined;
  isPending: boolean;
  isError: boolean;
  isRefetching: boolean;
  refetch: jest.Mock;
};

let mockTimetableQuery: MockQuery<TimetableSlot[]>;
let mockPeriodsQuery: MockQuery<TimetablePeriod[]>;
let mockClassesQuery: MockQuery<SchoolClass[]>;
let mockTakenQuery: MockQuery<Set<number>>;
let mockUser: AuthUser | null;

jest.mock('@teacher/features/schedule/hooks', () => ({
  useTimetable: () => mockTimetableQuery,
  usePeriods: () => mockPeriodsQuery,
}));

jest.mock('@teacher/features/dashboard/hooks', () => ({
  useClasses: () => mockClassesQuery,
}));

jest.mock('@teacher/features/attendance/hooks', () => ({
  useAttendanceTaken: () => mockTakenQuery,
}));

jest.mock('@teacher/features/duties/hooks', () => ({
  useMyDutyWallet: () => ({ data: undefined, isRefetching: false, refetch: jest.fn() }),
}));

jest.mock('@teacher/stores/auth-store', () => ({
  useAuthStore: (selector: (s: { user: AuthUser | null }) => unknown) => selector({ user: mockUser }),
}));

// Import TodayScreen after mocks are registered
// eslint-disable-next-line import/first
import TodayScreen from '../../../../../app/teacher/(app)/(tabs)/index';

// --- Shared fixtures ---
const TEACHER_USER: AuthUser = {
  id: 7,
  email: 'meera.sharma@dmps.edu.in',
  full_name: 'Meera Sharma',
  phone: null,
  roles: ['teacher'],
  institution_id: 1,
  institution: null,
  employee: null,
  teacher: null,
  effective_permissions: [
    'attendance.view', 'academics.view', 'communication.view', 'students.view',
    'classes.view', 'timetable.view', 'assignments.view', 'results.view',
  ],
};

const PERIODS: TimetablePeriod[] = [
  { id: 'p1', name: 'Period 1', startTime: '09:00', endTime: '09:45', isBreak: false },
  { id: 'brk', name: 'Recess', startTime: '09:45', endTime: '10:00', isBreak: true },
  { id: 'p2', name: 'Period 2', startTime: '10:00', endTime: '10:45', isBreak: false },
];

function makeSlot(overrides: Partial<TimetableSlot> & Pick<TimetableSlot, 'id' | 'day' | 'periodId'>): TimetableSlot {
  return {
    academicYear: '2026-27',
    classLevel: 'Class 5',
    section: 'A',
    subject: 'Mathematics',
    teacher: 'Meera Sharma',
    teacherId: 7,
    room: 'Room 101',
    status: 'active',
    ...overrides,
  };
}

const SLOTS: TimetableSlot[] = [
  makeSlot({ id: 1, day: 'Monday', periodId: 'p1', classLevel: 'Class 5', section: 'A', classId: 501, subject: 'Mathematics', room: 'Room 101' }),
  makeSlot({ id: 2, day: 'Monday', periodId: 'p2', classLevel: 'Class 5', section: 'A', classId: 501, subject: 'Science', room: 'Lab 2' }),
];

const CLASSES: SchoolClass[] = [
  { id: 501, name: 'Class 5', code: 'C5A', level: 'Class 5', section: 'A', status: 'active', students_count: 32, teaches: true, assigned_section_ids: null, subject_list: [{ id: 1, name: 'Mathematics' }, { id: 2, name: 'Science' }] },
  { id: 502, name: 'Class 6', code: 'C6B', level: 'Class 6', section: 'B', status: 'active', students_count: 28 },
];

const SCHEME_HTTP = 'http' + '://';
const SCHEME_HTTPS = 'https' + '://';
const MOCK_API_BASE = SCHEME_HTTPS + 'mock-api.local';

function makeQuery<T>(overrides: Partial<MockQuery<T>> = {}): MockQuery<T> {
  return {
    data: undefined,
    isPending: false,
    isError: false,
    isRefetching: false,
    refetch: jest.fn(),
    ...overrides,
  };
}

// ============================================================================
// 1. UNIT TESTS — Pure boundary, fuzzing & data-shape edge cases
// ============================================================================
describe('UNIT: Teacher Dashboard plan & branding rules', () => {
  describe('parseMinutes boundary & malformed inputs', () => {
    it.each([
      ['00:00', 0],
      ['23:59', 23 * 60 + 59],
      ['09:30:00', 9 * 60 + 30],
      ['12:00 AM', 0],
      ['12:00 PM', 12 * 60],
      ['2:05 pm', 14 * 60 + 5],
      [' 08:05 ', 8 * 60 + 5],
      ['13:00 pm', 13 * 60],
    ])('parses valid time %s -> %d', (input, expected) => {
      expect(parseMinutes(input)).toBe(expected);
    });

    it.each([null, undefined, '', '24:00', '09:60', '0:30 am', 'abc', '-01:00'])(
      'rejects invalid time %p',
      (input) => {
        expect(parseMinutes(input as string | null | undefined)).toBeNull();
      },
    );
  });

  describe('buildDayPeriods edge cases & confirmed BUG-D3 defects', () => {
    it('excludes breaks, sorts ascending, and keeps the latest slot on duplicate periodId (canonical, same as Timetable)', () => {
      const unsortedPeriods: TimetablePeriod[] = [
        { id: 'p2', name: 'P2', startTime: '10:00', endTime: '10:45', isBreak: false },
        { id: 'brk', name: 'Break', startTime: '09:45', endTime: '10:00', isBreak: true },
        { id: 'p1', name: 'P1', startTime: '09:00', endTime: '09:45', isBreak: false },
      ];
      const dupSlots: TimetableSlot[] = [
        makeSlot({ id: 2, day: 'Monday', periodId: 'p2', classLevel: 'Class 6', section: 'B', subject: 'History' }),
        makeSlot({ id: 1, day: 'Monday', periodId: 'p1', classLevel: 'Class 5', section: 'A', subject: 'Math' }),
        makeSlot({ id: 3, day: 'Monday', periodId: 'p1', classLevel: 'Class 9', section: 'C', subject: 'Duplicate' }),
      ];
      const result = buildDayPeriods(dupSlots, unsortedPeriods, 'Monday');
      expect(result.map((p) => p.id)).toEqual(['p1', 'p2']);
      expect(result[0]?.slot.subject).toBe('Duplicate');
    });

    it('[FIXED #26a] normalizes case/whitespace on weekday names in buildDayPeriods', () => {
      const lowercaseSlots: TimetableSlot[] = [
        makeSlot({ id: 1, day: 'monday', periodId: 'p1', classLevel: 'Class 5', section: 'A', subject: 'Math' }),
        makeSlot({ id: 2, day: ' MONDAY ', periodId: 'p2', classLevel: 'Class 6', section: 'B', subject: 'Science' }),
      ];
      expect(buildDayPeriods(lowercaseSlots, PERIODS, 'Monday')).toHaveLength(2);
    });

    it('[FIXED #26b] keeps inverted/zero periods visible with a sane span', () => {
      // Deliberate (see plan.test Period 6): bad legacy times must not hide
      // a class the teacher has to take; the span is repaired instead.
      const badPeriods: TimetablePeriod[] = [
        { id: 'p1', name: 'Inverted', startTime: '10:00', endTime: '09:00', isBreak: false },
        { id: 'p2', name: 'Zero', startTime: '09:00', endTime: '09:00', isBreak: false },
      ];
      const day = buildDayPeriods(SLOTS, badPeriods, 'Monday');
      expect(day).toHaveLength(2);
      for (const period of day) {
        expect(period.end).toBeGreaterThan(period.start);
        expect(parseMinutes(period.endTime)).toBeGreaterThan(parseMinutes(period.startTime) ?? 0);
      }
    });

    it('[FIXED #26c] coerces Postgres BIGINT numeric-vs-string periodId and classId lookups', () => {
      const numericPeriod = [{ id: 1 as unknown as string, name: 'P1', startTime: '09:00', endTime: '09:45', isBreak: false }];
      const stringSlot: TimetableSlot[] = [
        makeSlot({ id: 1, day: 'Monday', periodId: '1', classLevel: 'Class 5', section: 'A' }),
      ];
      expect(buildDayPeriods(stringSlot, numericPeriod, 'Monday')).toHaveLength(1);

      const stringIdSlot = { classId: '501' as unknown as number, classLevel: 'Grade V', section: 'A' };
      expect(findClassForSlot(stringIdSlot, CLASSES)?.id).toBe(501);
    });
  });

  describe('pickUpNext exact minute boundaries', () => {
    const dayPeriods = buildDayPeriods(SLOTS, PERIODS, 'Monday');

    it('treats start minute as current (0m) and exact end minute as done', () => {
      const at0900 = new Date(2026, 3, 13, 9, 0, 0);
      const at0945 = new Date(2026, 3, 13, 9, 45, 0);
      const at1045 = new Date(2026, 3, 13, 10, 45, 0);

      expect(pickUpNext(dayPeriods, at0900)).toMatchObject({ state: 'current', startsInMinutes: 0, period: { id: 'p1' } });
      expect(pickUpNext(dayPeriods, at0945)).toMatchObject({ state: 'next', startsInMinutes: 15, period: { id: 'p2' } });
      expect(pickUpNext(dayPeriods, at1045)).toBeNull();
    });
  });

  describe('labels & branding security hygiene', () => {
    it('normalizes roomLabel and classLabel cleanly', () => {
      expect(roomLabel('Room 103')).toBe('103');
      expect(roomLabel('  room   Lab 2  ')).toBe('Lab 2');
      expect(roomLabel('   ')).toBeNull();
      expect(classLabel({ classLevel: '', section: '' })).toBe('—');
    });

    it('rejects insecure logo schemes (http, javascript, svg data URL) and invalid hex', () => {
      expect(isUsableLogo(SCHEME_HTTP + 'school.local/logo.png')).toBe(false);
      expect(isUsableLogo('javascript:alert(1)')).toBe(false);
      expect(isUsableLogo('data:image/svg+xml;base64,PHN2Zz4=')).toBe(false);
      expect(isHexColour('#fff')).toBe(false);
      expect(isHexColour('#FF4F2E')).toBe(true);
    });

    it('[FIXED #33] branding isUsableLogo rejects hostless https scheme and oversized base64 payloads', () => {
      expect(isUsableLogo(SCHEME_HTTPS)).toBe(false);
      const hugePayload = `data:image/png;base64,${'A'.repeat(300_000)}`;
      expect(isUsableLogo(hugePayload)).toBe(false);
      const brand = fromInstitution({ name: 'Test School', logo_url: SCHEME_HTTPS });
      expect(brand.logoUrl).toBeNull();
    });
  });
});

// ============================================================================
// 2. WHITE-BOX TESTS — Timezone, ClassTimeline state, ApiClient, Auth/RBAC
// ============================================================================
describe('WHITE-BOX: Timezone split-brain, ClassTimeline state, ApiClient & RBAC', () => {
  it('[BUG-D1] todayIST uses UTC+5:30 while weekdayKey/minutesOf use device local timezone', () => {
    const instant = new Date('2026-04-12T20:00:00.000Z');
    expect(todayIST(instant)).toBe('2026-04-13');
    const expectedLocalDay = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][instant.getDay()];
    expect(weekdayKey(instant)).toBe(expectedLocalDay);
    expect(minutesOf(instant)).toBe(instant.getHours() * 60 + instant.getMinutes());
    if (instant.getTimezoneOffset() >= 0) {
      expect(weekdayKey(instant)).toBe('Sunday');
    }
  });

  it('[FIXED #27] ClassTimeline keeps "Now" chip & full opacity on running/upcoming rows when attendance is taken', async () => {
    const dayPeriods = buildDayPeriods(SLOTS, PERIODS, 'Monday');
    const entries: TimelineEntry[] = [
      { period: dayPeriods[0]!, state: 'current', taken: true },
      { period: dayPeriods[1]!, state: 'upcoming', taken: true },
    ];

    const { getByText, getAllByRole } = await render(<ClassTimeline entries={entries} onOpen={jest.fn()} />);
    expect(getByText('Now')).toBeTruthy();

    const buttons = getAllByRole('button');
    const runningStyle = StyleSheet.flatten(buttons[0]!.props.style);
    const upcomingStyle = StyleSheet.flatten(buttons[1]!.props.style);
    expect(runningStyle.opacity).toBeUndefined();
    expect(upcomingStyle.opacity).toBeUndefined();
  });

  describe('ApiClient security & error handling', () => {
    const originalFetch = globalThis.fetch;

    afterEach(() => {
      globalThis.fetch = originalFetch;
    });

    function makeTokenProvider(access = 'access-1', refresh = 'refresh-1'): SessionTokenProvider {
      let a: string | null = access;
      let r: string | null = refresh;
      return {
        getAccessToken: jest.fn(async () => a),
        getRefreshToken: jest.fn(async () => r),
        storeTokens: jest.fn(async (pair) => {
          a = pair.token;
          r = pair.refreshToken;
        }),
        clearTokens: jest.fn(async () => {
          a = null;
          r = null;
        }),
      };
    }

    it('[FIXED #32] 200 OK HTML captive-portal response throws network_error ApiError instead of returning undefined', async () => {
      globalThis.fetch = jest.fn(async () => ({
        ok: true,
        status: 200,
        text: async () => '<html><body>WiFi Login Portal</body></html>',
      })) as unknown as typeof fetch;

      const client = new ApiClient({ baseUrl: MOCK_API_BASE, tokens: makeTokenProvider() });
      await expect(client.get('/teachers/me/timetable')).rejects.toMatchObject({ code: 'network_error' });
    });

    it('403 Forbidden throws forbidden ApiError and does NOT call onSessionExpired', async () => {
      const onExpired = jest.fn();
      globalThis.fetch = jest.fn(async () => ({
        ok: false,
        status: 403,
        text: async () => JSON.stringify({ error: 'Account suspended' }),
      })) as unknown as typeof fetch;

      const client = new ApiClient({
        baseUrl: MOCK_API_BASE,
        tokens: makeTokenProvider(),
        onSessionExpired: onExpired,
      });

      await expect(client.get('/auth/me')).rejects.toMatchObject({ status: 403, code: 'forbidden' });
      expect(onExpired).not.toHaveBeenCalled();
    });

    it('deduplicates concurrent 401 token refreshes into a single /auth/refresh call', async () => {
      let callCount = 0;
      let refreshCount = 0;
      globalThis.fetch = jest.fn(async (url: string) => {
        if (url.endsWith('/auth/refresh')) {
          refreshCount += 1;
          return {
            ok: true,
            status: 200,
            json: async () => ({ data: { token: 'access-2', refreshToken: 'refresh-2' } }),
          };
        }
        callCount += 1;
        if (callCount <= 2) {
          return { ok: false, status: 401, text: async () => JSON.stringify({ error: 'Expired' }) };
        }
        return { ok: true, status: 200, text: async () => JSON.stringify({ data: { ok: true } }) };
      }) as unknown as typeof fetch;

      const tokens = makeTokenProvider();
      const client = new ApiClient({ baseUrl: MOCK_API_BASE, tokens, refreshRetryDelayMs: 1 });
      const [r1, r2] = await Promise.all([client.get('/a'), client.get('/b')]);

      expect(r1).toEqual({ ok: true });
      expect(r2).toEqual({ ok: true });
      expect(refreshCount).toBe(1);
      expect(tokens.storeTokens).toHaveBeenCalledTimes(1);
    });
  });

  describe('RBAC role isolation (getAvailableRoles)', () => {
    it('never grants teacher or staff access to parent/student-only accounts', () => {
      expect(getAvailableRoles({ ...TEACHER_USER, roles: ['parent'] })).toEqual(['parent']);
      expect(getAvailableRoles({ ...TEACHER_USER, roles: ['student'] })).toEqual([]);
      expect(getAvailableRoles({ ...TEACHER_USER, roles: ['parent', 'student'] })).toEqual(['parent']);
      expect(getAvailableRoles({ ...TEACHER_USER, roles: [], effective_permissions: [] })).toEqual([]);
      expect(getAvailableRoles(null)).toEqual([]);
    });

    it('grants teacher + staff only when an explicit non-teaching staff role is present', () => {
      expect(getAvailableRoles({ ...TEACHER_USER, roles: ['teacher'] })).toEqual(['teacher']);
      expect(getAvailableRoles({ ...TEACHER_USER, roles: ['teacher', 'librarian'] })).toEqual(['office', 'teacher']);
    });
  });
});

// ============================================================================
// 3. BLACK-BOX UI TESTS — TodayScreen rendered end-to-end via RNTL
// ============================================================================
describe('BLACK-BOX: TodayScreen (Teacher Dashboard)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockNow = new Date(Date.UTC(2026, 3, 13, 3, 45, 0)); // Monday 09:15 IST (during Period 1)
    mockUser = TEACHER_USER;
    mockTimetableQuery = makeQuery({ data: SLOTS });
    mockPeriodsQuery = makeQuery({ data: PERIODS });
    mockClassesQuery = makeQuery({ data: CLASSES });
    mockTakenQuery = makeQuery({ data: new Set<number>() });
  });

  it('fails closed (renders null) when user is null', async () => {
    mockUser = null;
    const { toJSON } = await render(<TodayScreen />);
    expect(toJSON()).toBeNull();
  });

  it('renders loading skeleton while timetable or periods are pending', async () => {
    mockTimetableQuery = makeQuery({ isPending: true });
    const { queryByText } = await render(<TodayScreen />);
    expect(queryByText('No classes today')).toBeNull();
    expect(queryByText('Take attendance')).toBeNull();
  });

  it('renders timetable error alert and hides "No classes today" when timetableQuery errors', async () => {
    mockTimetableQuery = makeQuery({ isError: true });
    const { getByText, queryByText } = await render(<TodayScreen />);
    expect(getByText(/Could not load your timetable/i)).toBeTruthy();
    expect(queryByText('No classes today')).toBeNull();
  });

  it('[FIXED #25] surfaces warning banner when classesQuery/takenQuery fail and refetches instead of misrouting to /diary', async () => {
    mockClassesQuery = makeQuery<SchoolClass[]>({ isError: true, data: undefined });
    mockTakenQuery = makeQuery<Set<number>>({ isError: true, data: undefined });

    const { getByRole, getAllByText } = await render(<TodayScreen />);
    expect(getByRole('alert')).toBeTruthy();

    const classRows = getAllByText('Class 5 A');
    await fireEvent.press(classRows[classRows.length - 1]!);
    expect(mockPush).not.toHaveBeenCalledWith('/teacher/(app)/(tabs)/diary');
    expect(mockClassesQuery.refetch).toHaveBeenCalled();
  });

  it('renders populated day and routes UpNext, Timeline, Notifications, and all 4 Quick Actions accurately', async () => {
    const { getByText, getAllByText, getByLabelText } = await render(<TodayScreen />);

    expect(getByText(/Good morning, Meera/i)).toBeTruthy();

    await fireEvent.press(getByLabelText('Notifications'));
    expect(mockPush).toHaveBeenCalledWith('/teacher/(app)/notifications');

    await fireEvent.press(getByText('Take attendance'));
    expect(mockPush).toHaveBeenCalledWith({
      pathname: '/teacher/(app)/attendance',
      params: { classId: '501' },
    });

    const classLabels = getAllByText('Class 5 A');
    await fireEvent.press(classLabels[classLabels.length - 1]!);
    expect(mockPush).toHaveBeenCalledWith('/teacher/(app)/classes/501');

    await fireEvent.press(getByText('Attendance'));
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/teacher/(app)/attendance', params: { classId: '501' } });

    await fireEvent.press(getByText('Marks'));
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/teacher/(app)/marks', params: { classId: '501' } });

    await fireEvent.press(getByText('Homework'));
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/teacher/(app)/assignments/create', params: { classId: '501' } });

    await fireEvent.press(getByText('Message'));
    expect(mockPush).toHaveBeenCalledWith('/teacher/(app)/(tabs)/messages');
  });

  it('shows "No classes today" when there are no slots for the current weekday', async () => {
    mockTimetableQuery = makeQuery({ data: [] });
    const { getByText } = await render(<TodayScreen />);
    expect(getByText('No classes today')).toBeTruthy();
  });

  it('shows all-done card after the last period ends while keeping timeline visible', async () => {
    mockNow = new Date(2026, 3, 13, 15, 0, 0); // 15:00 — after Period 2 (10:45)
    const { getByText, getAllByText } = await render(<TodayScreen />);
    expect(getByText(/All done/i)).toBeTruthy();
    expect(getAllByText('Class 5 A').length).toBeGreaterThanOrEqual(2);
  });
});

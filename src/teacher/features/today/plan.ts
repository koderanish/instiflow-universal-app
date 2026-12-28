import type { TimetablePeriod, TimetableSlot } from '@teacher/api/services/timetable.service';
import type { SchoolClass } from '@teacher/types/models';
import { slotInAssignedScope, type AssignedTarget } from '@teacher/features/classes/roles';

/** One teaching period of a day: the timetable slot joined with its period times (minutes since midnight). */
export interface DayPeriod {
  id: string;
  name: string;
  startTime: string;
  endTime: string;
  start: number;
  end: number;
  slot: TimetableSlot;
}

export type PeriodState = 'done' | 'current' | 'upcoming';

export interface UpNext {
  period: DayPeriod;
  /** `current` when the period is running now, `next` when it starts later today. */
  state: 'current' | 'next';
  /** Minutes until it starts (0 while it is running). */
  startsInMinutes: number;
}

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'] as const;

/** English weekday name as used by `/api/timetable` (`day`). */
export const weekdayKey = (date: Date): string => WEEKDAYS[date.getDay()] ?? 'Sunday';

/** Minutes since midnight for "09:30", "09:30:00", "9:30 AM" or "2:05 pm"; null when it cannot be read. */
export function parseMinutes(time: string | null | undefined): number | null {
  if (!time) return null;
  const match = /^\s*(\d{1,2}):(\d{2})(?::\d{2})?\s*([ap]m)?\s*$/i.exec(time);
  if (!match) return null;
  let hours = Number(match[1]);
  const minutes = Number(match[2]);
  const meridiem = match[3]?.toLowerCase();
  if (minutes > 59) return null;
  if (meridiem && hours === 0) return null;
  if (meridiem && hours >= 1 && hours <= 12) {
    hours = (hours % 12) + (meridiem === 'pm' ? 12 : 0);
  } else if (hours > 23) {
    return null;
  }
  // Backend period rows can carry a 24h hour with a stray meridiem
  // ("13:00 PM"): the hour is unambiguous, so read it as 24h instead of
  // dropping the period from Today/Diary while Timetable still shows it.
  return hours * 60 + minutes;
}

/** One 12h format everywhere: "08:00" -> "8:00 AM", "13:00 PM" -> "1:00 PM". Unreadable text passes through. */
export function displayTime(time: string): string {
  const minutes = parseMinutes(time);
  if (minutes === null) return time;
  const hours24 = Math.floor(minutes / 60);
  const mins = String(minutes % 60).padStart(2, '0');
  const hours12 = hours24 % 12 === 0 ? 12 : hours24 % 12;
  return `${hours12}:${mins} ${hours24 >= 12 ? 'PM' : 'AM'}`;
}

export const minutesOf = (date: Date): number => date.getHours() * 60 + date.getMinutes();

const INACTIVE_SLOT = /^(inactive|cancelled|canceled|deleted|disabled)$/i;

const norm = (value: string | null | undefined): string => (value ?? '').trim().toLowerCase();

/** "Mon", "monday" and "Monday" are the same timetable day. */
const normDay = (value: string | null | undefined): string => {
  const day = norm(value);
  return WEEKDAYS.find((name) => name.toLowerCase() === day || name.toLowerCase().slice(0, 3) === day.slice(0, 3))?.toLowerCase() ?? day;
};

/**
 * Canonical slot pick for one day, shared by Today, Diary and Timetable so
 * the three screens can never disagree. Scope is applied BEFORE dedupe
 * (an out-of-scope duplicate must not hide her real slot), then one slot
 * per period wins deterministically: active over inactive, newest academic
 * year, then highest slot id (the latest row, matching Timetable's old
 * last-wins). `targets === undefined` means the classes payload is not
 * known yet; an empty list is known-empty and fails closed.
 */
export function canonicalDaySlots(
  slots: readonly TimetableSlot[],
  day: string,
  targets?: readonly AssignedTarget[],
): Map<string, TimetableSlot> {
  const targetDay = normDay(day);
  const byPeriod = new Map<string, TimetableSlot>();
  for (const slot of slots) {
    const pid = slot.periodId !== null && slot.periodId !== undefined ? String(slot.periodId) : '';
    if (!pid || normDay(slot.day) !== targetDay) continue;
    if (targets !== undefined && !slotInAssignedScope(slot, targets)) continue;
    const current = byPeriod.get(pid);
    if (!current || slotRank(slot) > slotRank(current)) byPeriod.set(pid, slot);
  }
  return byPeriod;
}

const slotRank = (slot: TimetableSlot): string => {
  // Rank academic years by their starting year number, never by raw label:
  // "2026-2027", "2026-27" and a stray "2026-28" must not outrank the
  // current year on spelling alone.
  const yearStart = /(\d{4})/.exec(slot.academicYear ?? '')?.[1] ?? '0000';
  return [
    INACTIVE_SLOT.test((slot.status ?? '').trim()) ? '0' : '1',
    yearStart,
    String(Number(slot.id) || 0).padStart(12, '0'),
  ].join('|');
};

/**
 * The teaching periods of `day`, in time order. Breaks with no slot are
 * left out. A canonical slot is never silently dropped for bad period
 * metadata: when the period definition's times are unreadable or inverted
 * (legacy rows such as start "13:00 PM" with end "01:40 AM"), the slot's
 * own times are used, and when those fail too the period keeps its place
 * with a nominal 40-minute span so Today, Diary and Timetable all show
 * the same class instead of Today hiding it.
 */
export function buildDayPeriods(
  slots: readonly TimetableSlot[],
  periods: readonly TimetablePeriod[],
  day: string,
  targets?: readonly AssignedTarget[],
): DayPeriod[] {
  const slotByPeriod = canonicalDaySlots(slots, day, targets);
  const result: DayPeriod[] = [];
  periods.forEach((period, index) => {
    const slot = slotByPeriod.get(String(period.id));
    if (!slot) return;
    if (period.isBreak) return;
    let start = parseMinutes(period.startTime) ?? parseMinutes(slot.startTime);
    let end = parseMinutes(period.endTime) ?? parseMinutes(slot.endTime);
    if (start === null) start = 8 * 60 + index * 45;
    if (end === null || end <= start) {
      const slotEnd = parseMinutes(slot.endTime);
      end = slotEnd !== null && slotEnd > start ? slotEnd : start + 40;
    }
    const formatMinutes = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
    result.push({
      id: String(period.id),
      name: period.name,
      startTime: parseMinutes(period.startTime) !== null ? period.startTime : parseMinutes(slot.startTime) !== null ? (slot.startTime as string) : formatMinutes(start),
      endTime:
        parseMinutes(period.endTime) !== null && (parseMinutes(period.endTime) ?? 0) > start
          ? period.endTime
          : parseMinutes(slot.endTime) !== null && (parseMinutes(slot.endTime) ?? 0) > start
            ? (slot.endTime as string)
            : formatMinutes(end),
      start,
      end,
      slot,
    });
  });
  return result.sort((a, b) => a.start - b.start || a.end - b.end);
}

export function periodState(period: Pick<DayPeriod, 'start' | 'end'>, now: Date): PeriodState {
  const minute = minutesOf(now);
  if (minute >= period.end) return 'done';
  if (minute >= period.start) return 'current';
  return 'upcoming';
}

/** The period running now, otherwise the next one today; null when the day is over (or empty). */
export function pickUpNext(periods: readonly DayPeriod[], now: Date): UpNext | null {
  const minute = minutesOf(now);
  const ordered = [...periods].sort((a, b) => a.start - b.start);
  const current = ordered.find((p) => minute >= p.start && minute < p.end);
  if (current) return { period: current, state: 'current', startsInMinutes: 0 };
  const next = ordered.find((p) => p.start > minute);
  return next ? { period: next, state: 'next', startsInMinutes: next.start - minute } : null;
}

/** "Class 5" + "A" -> "Class 5 A". */
export const classLabel = (slot: Pick<TimetableSlot, 'classLevel' | 'section'>): string =>
  [slot.classLevel, slot.section].filter(Boolean).join(' ') || '—';

/** Room names sometimes already contain the word ("Room 103"): drop a leading "Room " so labels never read "Room Room 103". */
export const roomLabel = (room: string | null | undefined): string | null => {
  if (typeof room !== 'string') return null;
  const clean = room.trim().replace(/^room\s+/i, '').trim();
  return clean === '' ? null : clean;
};

/** The class id a slot carries, when the backend sends one (`classId` or `class_id`), coercing Postgres BIGINT strings. */
const slotClassId = (slot: Pick<TimetableSlot, 'classId' | 'class_id'>): number | null => {
  const raw: unknown = slot.classId ?? slot.class_id;
  if (raw === null || raw === undefined || (typeof raw === 'string' && raw.trim() === '')) return null;
  const n = Number(raw);
  return Number.isFinite(n) && n > 0 ? n : null;
};

/** The class a timetable slot belongs to: by class id when the slot has one and it is a known class, else by level and section name. */
export function findClassForSlot(slot: Pick<TimetableSlot, 'classLevel' | 'section' | 'classId' | 'class_id'>, classes: readonly SchoolClass[]): SchoolClass | null {
  const id = slotClassId(slot);
  if (id !== null) {
    const byId = classes.find((c) => Number(c.id) === id);
    if (byId) return byId;
  }
  const level = norm(slot.classLevel);
  if (!level) return null;
  const section = norm(slot.section).replace(/^section\s+/, '');
  const named = classes.filter((c) => norm(c.name) === level || norm(c.level) === level);
  return named.find((c) => norm(c.section).replace(/^section\s+/, '') === section) ?? (section ? null : (named[0] ?? null));
}

/** Classes that already started today, each once, in time order: where attendance is due. */
export function startedClasses(periods: readonly DayPeriod[], now: Date): DayPeriod[] {
  const seen = new Set<string>();
  const out: DayPeriod[] = [];
  for (const period of periods) {
    if (periodState(period, now) === 'upcoming') continue;
    const key = classLabel(period.slot);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(period);
  }
  return out;
}

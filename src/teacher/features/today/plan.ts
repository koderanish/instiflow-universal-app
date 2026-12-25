import type { TimetablePeriod, TimetableSlot } from '@teacher/api/services/timetable.service';
import type { SchoolClass } from '@teacher/types/models';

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
  if (meridiem) {
    if (hours < 1 || hours > 12) return null;
    hours = (hours % 12) + (meridiem === 'pm' ? 12 : 0);
  } else if (hours > 23) {
    return null;
  }
  return hours * 60 + minutes;
}

/** "09:30:00" -> "09:30"; anything else is shown as received. */
export const displayTime = (time: string): string => /^\d{1,2}:\d{2}:\d{2}$/.test(time) ? time.slice(0, -3) : time;

export const minutesOf = (date: Date): number => date.getHours() * 60 + date.getMinutes();

/** The teaching periods of `day`, in time order. Breaks, free periods and unreadable/inverted times are left out. */
export function buildDayPeriods(slots: readonly TimetableSlot[], periods: readonly TimetablePeriod[], day: string): DayPeriod[] {
  const targetDay = norm(day);
  const slotByPeriod = new Map<string, TimetableSlot>();
  for (const slot of slots) {
    const pid = slot.periodId !== null && slot.periodId !== undefined ? String(slot.periodId) : '';
    if (norm(slot.day) === targetDay && pid && !slotByPeriod.has(pid)) slotByPeriod.set(pid, slot);
  }
  const result: DayPeriod[] = [];
  for (const period of periods) {
    if (period.isBreak) continue;
    const slot = slotByPeriod.get(String(period.id));
    const start = parseMinutes(period.startTime);
    const end = parseMinutes(period.endTime);
    if (!slot || start === null || end === null || end <= start) continue;
    result.push({ id: String(period.id), name: period.name, startTime: period.startTime, endTime: period.endTime, start, end, slot });
  }
  return result.sort((a, b) => a.start - b.start);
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

const norm = (value: string | null | undefined): string => (value ?? '').trim().toLowerCase();

/** The class id a slot carries, when the backend sends one (`classId` or `class_id`), coercing Postgres BIGINT strings. */
const slotClassId = (slot: Pick<TimetableSlot, 'classId' | 'class_id'>): number | null => {
  const raw: unknown = slot.classId ?? slot.class_id;
  if (raw === null || raw === undefined || (typeof raw === 'string' && raw.trim() === '')) return null;
  const n = Number(raw);
  return Number.isFinite(n) ? n : null;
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
  const section = norm(slot.section);
  const named = classes.filter((c) => norm(c.name) === level || norm(c.level) === level);
  return named.find((c) => norm(c.section) === section) ?? (section ? null : (named[0] ?? null));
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

import { z } from 'zod';

export interface ExamSlot {
  id: string;
  subject: string;
  className: string | null;
  /** YYYY-MM-DD, or null when the backend sent nothing usable. */
  date: string | null;
  /** HH:mm (24h) or null. */
  startTime: string | null;
  endTime: string | null;
  venue: string | null;
}

export interface ExamDay {
  /** YYYY-MM-DD, or null for slots without a date (listed last). */
  date: string | null;
  slots: ExamSlot[];
}

const text = z.union([z.string(), z.number()]).nullable().optional();

const rawSlotSchema = z.object({
  id: text,
  subject: text,
  subject_name: text,
  subjectName: text,
  className: text,
  class_name: text,
  examDate: text,
  exam_date: text,
  date: text,
  startTime: text,
  start_time: text,
  endTime: text,
  end_time: text,
  venue: text,
});

const clean = (value: string | number | null | undefined): string | null => {
  if (value === null || value === undefined) return null;
  const s = String(value).trim();
  return s === '' ? null : s;
};

const toDate = (value: string | null): string | null => {
  const match = value ? /^(\d{4})-(\d{2})-(\d{2})/.exec(value) : null;
  return match ? `${match[1]}-${match[2]}-${match[3]}` : null;
};

/** "09:00", "9:00:00" or "09:00:00+05:30" become "09:00"; anything else is dropped. */
export const toClock = (value: string | null): string | null => {
  const match = value ? /^(\d{1,2}):(\d{2})/.exec(value) : null;
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours > 23 || minutes > 59) return null;
  return `${String(hours).padStart(2, '0')}:${match[2]}`;
};

/** "14:30" becomes "2:30 PM". */
export const formatClock = (clock: string | null): string | null => {
  const valid = toClock(clock);
  if (!valid) return null;
  const hours = Number(valid.slice(0, 2));
  const suffix = hours >= 12 ? 'PM' : 'AM';
  return `${hours % 12 === 0 ? 12 : hours % 12}:${valid.slice(3)} ${suffix}`;
};

/** "9:00 AM - 11:00 AM", "9:00 AM" when only the start is known, or null. */
export const formatTimeRange = (slot: Pick<ExamSlot, 'startTime' | 'endTime'>): string | null => {
  const start = formatClock(slot.startTime);
  const end = formatClock(slot.endTime);
  if (start && end) return `${start} - ${end}`;
  return start ?? end;
};

export const mapExamSlot = (raw: unknown, fallbackId: number): ExamSlot | null => {
  const parsed = rawSlotSchema.safeParse(raw);
  if (!parsed.success) return null;
  const r = parsed.data;
  const subject = clean(r.subject) ?? clean(r.subject_name) ?? clean(r.subjectName);
  if (!subject) return null;
  return {
    id: clean(r.id) ?? `slot-${fallbackId}`,
    subject,
    className: clean(r.className) ?? clean(r.class_name),
    date: toDate(clean(r.examDate) ?? clean(r.exam_date) ?? clean(r.date)),
    startTime: toClock(clean(r.startTime) ?? clean(r.start_time)),
    endTime: toClock(clean(r.endTime) ?? clean(r.end_time)),
    venue: clean(r.venue),
  };
};

/** Accepts a bare array or `{ subjectSchedules }` / `{ schedules }` objects; anything else is an empty schedule. */
export const mapExamSchedule = (raw: unknown): ExamSlot[] => {
  let list: unknown[] = [];
  if (Array.isArray(raw)) list = raw;
  else if (raw !== null && typeof raw === 'object') {
    const obj = raw as Record<string, unknown>;
    const inner = obj.subjectSchedules ?? obj.schedules;
    if (Array.isArray(inner)) list = inner;
  }
  return list.map((item, index) => mapExamSlot(item, index)).filter((slot): slot is ExamSlot => slot !== null);
};

const byTime = (a: ExamSlot, b: ExamSlot): number => (a.startTime ?? '99:99').localeCompare(b.startTime ?? '99:99') || a.subject.localeCompare(b.subject);

/** Groups slots by day, earliest day first (undated last) and earliest slot first within a day. */
export const groupByDay = (slots: readonly ExamSlot[]): ExamDay[] => {
  const days = new Map<string | null, ExamSlot[]>();
  for (const slot of slots) days.set(slot.date, [...(days.get(slot.date) ?? []), slot]);
  return [...days.entries()]
    .sort(([a], [b]) => (a === null ? 1 : b === null ? -1 : a.localeCompare(b)))
    .map(([date, daySlots]) => ({ date, slots: [...daySlots].sort(byTime) }));
};

import { z } from 'zod';

import { fromISODate, toISODate } from './status';

export interface HistoryRecord {
  /** YYYY-MM-DD */
  date: string;
  status: string;
}

export interface HistoryDay {
  date: string;
  present: number;
  absent: number;
  late: number;
  /** Anything else the backend stores, such as `leave`. */
  other: number;
  total: number;
}

export interface MonthRef {
  year: number;
  /** 1 to 12 */
  month: number;
}

const rawRecordSchema = z.object({
  attendance_date: z.string().nullable().optional(),
  date: z.string().nullable().optional(),
  status: z.string().nullable().optional(),
});

/** Takes the YYYY-MM-DD prefix of a date or timestamp; null when there is none. */
export const toDay = (value: string | null | undefined): string | null => {
  const match = value ? /^(\d{4})-(\d{2})-(\d{2})/.exec(value) : null;
  return match ? `${match[1]}-${match[2]}-${match[3]}` : null;
};

/** Accepts a bare array of attendance rows; rows without a usable date are dropped. */
export const mapHistoryRecords = (raw: unknown): HistoryRecord[] => {
  if (!Array.isArray(raw)) return [];
  const records: HistoryRecord[] = [];
  for (const item of raw) {
    const parsed = rawRecordSchema.safeParse(item);
    if (!parsed.success) continue;
    const date = toDay(parsed.data.attendance_date ?? parsed.data.date);
    if (date) records.push({ date, status: (parsed.data.status ?? '').trim().toLowerCase() });
  }
  return records;
};

/** One row per day with counts, newest day first. */
export const summarizeByDay = (records: readonly HistoryRecord[]): HistoryDay[] => {
  const days = new Map<string, HistoryDay>();
  for (const record of records) {
    const day = days.get(record.date) ?? { date: record.date, present: 0, absent: 0, late: 0, other: 0, total: 0 };
    if (record.status === 'present') day.present += 1;
    else if (record.status === 'absent') day.absent += 1;
    else if (record.status === 'late') day.late += 1;
    else day.other += 1;
    day.total += 1;
    days.set(record.date, day);
  }
  return [...days.values()].sort((a, b) => b.date.localeCompare(a.date));
};

const pad = (n: number): string => String(n).padStart(2, '0');

/** First and last day of a month as YYYY-MM-DD. */
export const monthRange = ({ year, month }: MonthRef): { from: string; to: string } => {
  const lastDay = new Date(year, month, 0).getDate();
  return { from: `${year}-${pad(month)}-01`, to: `${year}-${pad(month)}-${pad(lastDay)}` };
};

export const shiftMonth = ({ year, month }: MonthRef, delta: number): MonthRef => {
  const index = year * 12 + (month - 1) + delta;
  return { year: Math.floor(index / 12), month: (index % 12) + 1 };
};

export const monthOf = (d: Date): MonthRef => ({ year: d.getFullYear(), month: d.getMonth() + 1 });

export const sameMonth = (a: MonthRef, b: MonthRef): boolean => a.year === b.year && a.month === b.month;

/** Accepts only a real YYYY-MM-DD; used for the `date` link param of the attendance screen. */
export const validDayParam = (value: string | undefined): string | null => {
  if (!value || value.length !== 10 || !toDay(value)) return null;
  return toISODate(fromISODate(value)) === value ? value : null;
};

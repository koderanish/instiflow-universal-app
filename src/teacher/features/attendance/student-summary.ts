import { z } from 'zod';

export type DayStatus = 'present' | 'absent' | 'late';

export interface StudentAttendanceSummary {
  present: number;
  absent: number;
  late: number;
  total: number;
  /** Whole percent 0..100, null when there are no records. */
  percent: number | null;
  /** Newest first. */
  recent: { date: string; status: DayStatus }[];
}

const num = z.union([z.number(), z.string()]).nullable().optional();

const rawSummarySchema = z.object({
  present: num,
  absent: num,
  late: num,
  total: num,
  percent: num,
  recent: z.array(z.object({ date: z.string().nullable().optional(), status: z.string().nullable().optional() })).nullable().optional(),
});

const toCount = (value: string | number | null | undefined): number => {
  const n = Number(value ?? 0);
  return Number.isFinite(n) && n > 0 ? Math.round(n) : 0;
};

const toDayStatus = (value: string | null | undefined): DayStatus | null => {
  const v = (value ?? '').toLowerCase();
  return v === 'present' || v === 'absent' || v === 'late' ? v : null;
};

const clampPercent = (value: number): number => Math.min(100, Math.max(0, Math.round(value)));

export const mapAttendanceSummary = (raw: unknown): StudentAttendanceSummary => {
  const parsed = rawSummarySchema.safeParse(raw);
  const r: Partial<z.infer<typeof rawSummarySchema>> = parsed.success ? parsed.data : {};
  const present = toCount(r.present);
  const absent = toCount(r.absent);
  const late = toCount(r.late);
  const total = toCount(r.total) || present + absent + late;
  const given = r.percent === null || r.percent === undefined || r.percent === '' ? null : Number(r.percent);
  const percent = given !== null && Number.isFinite(given) ? clampPercent(given) : total > 0 ? clampPercent(((present + late) / total) * 100) : null;
  const recent: StudentAttendanceSummary['recent'] = [];
  for (const entry of r.recent ?? []) {
    const status = toDayStatus(entry.status);
    if (status && entry.date) recent.push({ date: entry.date, status });
  }
  return { present, absent, late, total, percent, recent };
};

/** "92%" or an em dash when unknown. */
export const formatPercent = (percent: number | null): string => (percent === null ? '—' : `${clampPercent(percent)}%`);

export const percentTone = (percent: number | null): 'success' | 'warning' | 'danger' | 'neutral' => (percent === null ? 'neutral' : percent >= 85 ? 'success' : percent >= 70 ? 'warning' : 'danger');

export const dayTone = (status: DayStatus): 'success' | 'warning' | 'danger' => (status === 'present' ? 'success' : status === 'late' ? 'warning' : 'danger');

/** The last `count` days, oldest on the left so the newest sits at the right edge. */
export const lastDays = (recent: StudentAttendanceSummary['recent'], count: number): StudentAttendanceSummary['recent'] => [...recent].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0)).slice(0, count).reverse();

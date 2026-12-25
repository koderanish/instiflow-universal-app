import { encodeSegment } from '@shared/utils/api-path';
import type { ClassLogEntry, NewClassLogEntry } from '@teacher/types/models';
import { currentLocale, currentT } from '@teacher/i18n';
import { daysBetweenISO, todayIST } from '@teacher/utils/date-ist';
import { formatLocaleDate } from '@teacher/utils/format';
import type { ApiClient } from '../client';

/** Row shape of GET /api/class-logs (backend/src/modules/school/class-logs). */
type ClassLogRow = {
  id: number | string;
  timetable_slot_id: number | null;
  log_date: string;
  log_time: string | null;
  class_name: string;
  section: string | null;
  subject: string;
  homework: string | null;
  unit_title: string | null;
  chapter_title: string | null;
  topic: string | null;
  completed_topics: string[] | null;
  topic_progress: number;
  notes: string | null;
  created_at: string;
};

/** `YYYY-MM-DD` of a backend date, which may arrive as a bare date or a full timestamp. */
const dayOf = (value: string): string => value.slice(0, 10);

/** A calendar day built at local noon so no timezone shifts it onto another date. */
const calendarDate = (isoDay: string): Date => {
  const [y, m, d] = isoDay.split('-').map(Number);
  return new Date(y ?? 1970, (m ?? 1) - 1, d ?? 1, 12);
};

function dayLabelFor(isoDate: string): string {
  const t = currentT();
  const diffDays = daysBetweenISO(dayOf(isoDate), todayIST());
  if (diffDays === 0) return t('classlog.dayToday');
  if (diffDays === 1) return t('classlog.dayYesterday');
  return formatLocaleDate(calendarDate(dayOf(isoDate)), currentLocale(), { weekday: 'long' });
}

function toEntry(row: ClassLogRow): ClassLogEntry {
  return {
    id: String(row.id),
    date: row.log_date,
    displayDate: formatLocaleDate(calendarDate(dayOf(row.log_date)), currentLocale(), { day: '2-digit', month: 'short', year: 'numeric' }),
    dayLabel: dayLabelFor(row.log_date),
    time: row.log_time ?? '',
    className: row.class_name,
    section: row.section ?? '',
    subject: row.subject,
    timetableSlotId: row.timetable_slot_id === null || row.timetable_slot_id === undefined ? null : Number(row.timetable_slot_id),
    homework: row.homework ?? '',
    unitTitle: row.unit_title ?? '',
    chapterTitle: row.chapter_title ?? '',
    topic: row.topic ?? '',
    completedTopics: row.completed_topics ?? [],
    topicProgress: row.topic_progress,
    notes: row.notes ?? '',
    createdAt: row.created_at,
  };
}

/**
 * Class-log service — REAL InstiFlow backend contract:
 * - GET    /api/class-logs  -> ClassLogRow[] (teachers: own logs only; from/to filter)
 * - POST   /api/class-logs  -> ClassLogRow (409 when this slot is already logged for the day)
 * - PUT    /api/class-logs/:id -> ClassLogRow (own logs, content fields only)
 * - DELETE /api/class-logs/:id
 */
export function createClassLogsService(client: ApiClient) {
  return {
    async list(params?: { limit?: number; offset?: number; from?: string; to?: string }): Promise<ClassLogEntry[]> {
      const rows = await client.get<ClassLogRow[]>('/class-logs', params);
      return (rows ?? []).map(toEntry);
    },
    async create(entry: NewClassLogEntry): Promise<ClassLogEntry> {
      const row = await client.post<ClassLogRow>('/class-logs', {
        log_date: entry.date,
        log_time: entry.time || null,
        class_name: entry.className,
        section: entry.section || null,
        subject: entry.subject,
        timetable_slot_id: entry.timetableSlotId,
        homework: entry.homework || null,
        unit_title: entry.unitTitle || null,
        chapter_title: entry.chapterTitle || null,
        topic: entry.topic || null,
        completed_topics: entry.completedTopics,
        topic_progress: entry.topicProgress,
        notes: entry.notes || null,
      });
      return toEntry(row);
    },
    async update(id: string, patch: { topic?: string; homework?: string; notes?: string; log_time?: string }): Promise<ClassLogEntry> {
      const row = await client.put<ClassLogRow>(`/class-logs/${encodeSegment(id)}`, patch);
      return toEntry(row);
    },
    remove(id: string): Promise<void> {
      return client.delete<void>(`/class-logs/${encodeSegment(id)}`);
    },
  };
}

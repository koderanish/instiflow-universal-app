import type { TimetableSlot } from '@teacher/api/services/timetable.service';
import type { DayPeriod } from '@teacher/features/today/plan';
import type { ClassLogEntry, SyllabusChapter, SyllabusUnit } from '@teacher/types/models';

/**
 * Pure logic for the timetable-driven daily class log. Statuses are derived —
 * nothing is stored: a log exists (completed), the slot started without one
 * (pending), the slot is in the future (upcoming). Past dates without a log
 * read as not conducted.
 */

export type DayLogStatus = 'completed' | 'pending' | 'upcoming';

export interface DayLogRow {
  key: string;
  slotId: number | null;
  startTime: string;
  endTime: string;
  subject: string;
  classLabel: string;
  log: ClassLogEntry | null;
  status: DayLogStatus;
}

const norm = (v: unknown): string => String(v ?? '').trim().replace(/\s+/g, ' ').toLowerCase();

/** Slot class/section/subject vs a log row, tolerant of spacing and case. */
export function logMatchesSlot(log: Pick<ClassLogEntry, 'className' | 'section' | 'subject'>, slot: Pick<TimetableSlot, 'classLevel' | 'section' | 'subject'>): boolean {
  return norm(log.className) === norm(slot.classLevel) && norm(log.section) === norm(slot.section) && norm(log.subject) === norm(slot.subject);
}

/** The log for this slot on this ISO date, if the teacher already completed it. */
export function logForSlot(logs: readonly ClassLogEntry[], slot: Pick<TimetableSlot, 'classLevel' | 'section' | 'subject'>, dateISO: string): ClassLogEntry | null {
  return logs.find((l) => l.date.slice(0, 10) === dateISO && logMatchesSlot(l, slot)) ?? null;
}

export function slotStatus(startMin: number, endMin: number, nowMin: number, logged: boolean): DayLogStatus {
  if (logged) return 'completed';
  return nowMin >= startMin ? 'pending' : 'upcoming';
}

export interface DaySummary {
  total: number;
  completed: number;
  pending: number;
  upcoming: number;
}

export function daySummary(statuses: readonly DayLogStatus[]): DaySummary {
  return {
    total: statuses.length,
    completed: statuses.filter((s) => s === 'completed').length,
    pending: statuses.filter((s) => s === 'pending').length,
    upcoming: statuses.filter((s) => s === 'upcoming').length,
  };
}

export interface MonthCell {
  iso: string;
  dateNum: number;
  isToday: boolean;
}

/** Month grid rows (Monday-first, 7 columns); null pads days outside the month. */
export function monthGrid(year: number, month: number, todayISO: string): (MonthCell | null)[][] {
  const first = new Date(year, month - 1, 1);
  const lead = (first.getDay() + 6) % 7;
  const daysInMonth = new Date(year, month, 0).getDate();
  const cells: (MonthCell | null)[] = [];
  for (let i = 0; i < lead; i += 1) cells.push(null);
  for (let d = 1; d <= daysInMonth; d += 1) {
    const iso = `${year}-${`${month}`.padStart(2, '0')}-${`${d}`.padStart(2, '0')}`;
    cells.push({ iso, dateNum: d, isToday: iso === todayISO });
  }
  while (cells.length % 7 !== 0) cells.push(null);
  const rows: (MonthCell | null)[][] = [];
  for (let i = 0; i < cells.length; i += 7) rows.push(cells.slice(i, i + 7));
  return rows;
}

/** Inclusive ISO range of a calendar month, for fetching that month's logs. */
export function monthRange(year: number, month: number): { from: string; to: string } {
  const mm = `${month}`.padStart(2, '0');
  const last = new Date(year, month, 0).getDate();
  return { from: `${year}-${mm}-01`, to: `${year}-${mm}-${`${last}`.padStart(2, '0')}` };
}

/** ISO dates that have at least one log — drives the calendar dots. */
export function datesWithLogs(logs: readonly Pick<ClassLogEntry, 'date'>[]): Set<string> {
  const out = new Set<string>();
  for (const l of logs) out.add(l.date.slice(0, 10));
  return out;
}

export function toISODate(d: Date): string {
  const m = `${d.getMonth() + 1}`.padStart(2, '0');
  const day = `${d.getDate()}`.padStart(2, '0');
  return `${d.getFullYear()}-${m}-${day}`;
}

/** Build timeline rows for today's periods that actually have a class. */
export function dayRows(periods: readonly DayPeriod[], logs: readonly ClassLogEntry[], dateISO: string, nowMin: number): DayLogRow[] {
  return periods
    .filter((p) => p.slot.classLevel)
    .map((p) => {
      const log = logForSlot(logs, p.slot, dateISO);
      const slotId = typeof p.slot.id === 'number' && Number.isInteger(p.slot.id) ? p.slot.id : null;
      return {
        key: `${p.id}`,
        slotId,
        startTime: p.startTime,
        endTime: p.endTime,
        subject: p.slot.subject ?? '',
        classLabel: [p.slot.classLevel, p.slot.section].filter(Boolean).join(' · '),
        log,
        status: slotStatus(p.start, p.end, nowMin, log !== null),
      };
    });
}

/** Whole-number percentage, safe for a zero total. */
export function progressPercent(done: number, total: number): number {
  if (!Number.isFinite(done) || !Number.isFinite(total) || total <= 0) return 0;
  const pct = Math.round((Math.max(0, done) / total) * 100);
  return Math.min(100, Math.max(0, pct));
}

/** Completed/total chapters across syllabus units — the Overall Syllabus number. */
export function syllabusProgress(units: readonly SyllabusUnit[]): { total: number; completed: number; percentage: number } {
  return effectiveProgress(units);
}

/** Alphanumeric tokens of a class label, e.g. "Class 10 · A" -> ["class", "10", "a"]. */
function classTokens(label: string): string[] {
  return label.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
}
/**
 * Syllabus units for one timetable row: same subject (case-insensitive) and a
 * class that matches the row, or has no class (applies to every class). When
 * nothing matches by class, falls back to every unit of that subject so the
 * teacher still gets syllabus options instead of a dead dropdown.
 */
export function unitsForRow(units: readonly SyllabusUnit[], classLabel: string, subject: string): SyllabusUnit[] {
  const wantSubject = norm(subject);
  if (!wantSubject) return [];
  const bySubject = units.filter((u) => norm(u.subjectName ?? '') === wantSubject);
  if (bySubject.length === 0) return [];
  const wantTokens = classTokens(classLabel);
  const byClass = bySubject.filter((u) => {
    const tokens = classTokens(`${u.className ?? ''} ${u.section ?? ''}`);
    if (tokens.length === 0) return true;
    if (wantTokens.length === 0) return true;
    const [small, big] = tokens.length <= wantTokens.length ? [tokens, wantTokens] : [wantTokens, tokens];
    return small.every((t) => big.includes(t));
  });
  return byClass.length > 0 ? byClass : bySubject;
}

/**
 * Evidence keys of chapters the teacher has taught and logged as completed:
 * "subject|class|unit|chapter" (lowercased, spacing-tolerant). The class log
 * is the source of truth for coverage; syllabus ticks derive from this set
 * instead of a stored percentage. Only logs that carry all four labels and
 * read as completed count — legacy free-text logs without unit/chapter stay
 * out until Phase 2 links them by id.
 */
export function taughtChapterKey(
  parts: Pick<ClassLogEntry, 'subject' | 'className' | 'unitTitle' | 'chapterTitle'>
): string | null {
  const key = [parts.subject, parts.className, parts.unitTitle, parts.chapterTitle]
    .map((p) => norm(p))
    .join('|');
  return key.split('|').every(Boolean) ? key : null;
}

export function isLogCompleted(log: Pick<ClassLogEntry, 'topicProgress' | 'completedTopics'>): boolean {
  return log.topicProgress >= 100 || log.completedTopics.length > 0;
}

export function taughtChapters(
  logs: readonly Pick<ClassLogEntry, 'subject' | 'className' | 'unitTitle' | 'chapterTitle' | 'topic' | 'topicProgress' | 'completedTopics'>[]
): Set<string> {
  const out = new Set<string>();
  for (const log of logs) {
    if (!isLogCompleted(log)) continue;
    // Primary chapter plus every extra covered topic (a ticked topic names
    // its chapter, so multi-chapter periods tick each chapter taught).
    const chapters = [log.chapterTitle, ...log.completedTopics];
    for (const chapter of chapters) {
      const key = taughtChapterKey({ ...log, chapterTitle: chapter });
      if (key) out.add(key);
    }
  }
  return out;
}

/** Syllabus chapter key in the same shape, for lookup in taughtChapters(). */
export function syllabusChapterKey(
  subjectName: string | null,
  className: string | null,
  unitTitle: string,
  chapterTitle: string
): string | null {
  return taughtChapterKey({
    subject: subjectName ?? '',
    className: className ?? '',
    unitTitle,
    chapterTitle,
  });
}

const isStoredDone = (chapter: Pick<SyllabusChapter, 'status'>): boolean =>
  String(chapter.status ?? '').trim().toLowerCase() === 'completed';

/**
 * Effective syllabus progress: stored ticks plus evidence from taught class
 * logs. The single counting rule behind every progress bar (Today preview,
 * History, Syllabus screen), so they can never disagree.
 */
export function effectiveProgress(
  units: readonly SyllabusUnit[],
  evidence: ReadonlySet<string> = new Set()
): { total: number; completed: number; percentage: number } {
  let total = 0;
  let completed = 0;
  for (const u of units) {
    for (const c of u.chapters) {
      total += 1;
      if (isStoredDone(c) || evidence.has(syllabusChapterKey(u.subjectName, u.className, u.title, c.title) ?? '')) {
        completed += 1;
      }
    }
  }
  return { total, completed, percentage: progressPercent(completed, total) };
}

export interface LogGroup {
  subject: string;
  className: string;
  section: string;
  logs: ClassLogEntry[];
}

/**
 * One card per subject per day: logs of the same subject + class (+ section)
 * fold into a single group so a twice-logged period never shows two cards.
 * Order follows the input (API returns newest first).
 */
export function groupLogsBySubject(logs: readonly ClassLogEntry[]): LogGroup[] {
  const groups: LogGroup[] = [];
  const index = new Map<string, LogGroup>();
  for (const log of logs) {
    const key = [norm(log.subject), norm(log.className), norm(log.section)].join('|');
    let group = index.get(key);
    if (!group) {
      group = { subject: log.subject, className: log.className, section: log.section, logs: [] };
      index.set(key, group);
      groups.push(group);
    }
    group.logs.push(log);
  }
  return groups;
}

export interface SyllabusLine {
  /** "Unit 1 · Numbers → Counting to 100" (unit and chapter collapsed). */
  breadcrumb: string;
  /** Topic on its own line; empty when it repeats the chapter. */
  topic: string;
  /** The log reads as completed. */
  done: boolean;
}

/**
 * One uniform rendering rule for every saved log (Today rows, History
 * entries): unit + chapter collapse into a single breadcrumb, and the topic
 * prints only when it says something the chapter line does not. This is what
 * keeps differently-created logs (typed, syllabus-tapped, legacy) looking
 * identical instead of repeating "Varn Vyavastha / Varn Vyavastha ✓".
 */
export function syllabusLines(
  log: Pick<ClassLogEntry, 'unitTitle' | 'chapterTitle' | 'topic' | 'topicProgress' | 'completedTopics'>
): SyllabusLine | null {
  const unit = log.unitTitle.trim();
  const chapter = log.chapterTitle.trim();
  const topic = log.topic.trim();
  if (!unit && !chapter && !topic) return null;
  const breadcrumb = [unit, chapter].filter(Boolean).join(' → ');
  const repeatsChapter = topic !== '' && topic.toLowerCase() === chapter.toLowerCase();
  return {
    breadcrumb,
    topic: !repeatsChapter ? topic : '',
    done: isLogCompleted(log),
  };
}

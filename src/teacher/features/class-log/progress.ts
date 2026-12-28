import type { AssignedTarget } from '@teacher/features/classes/roles';
import type { ClassLogEntry, SyllabusChapter, SyllabusUnit } from '@teacher/types/models';

/**
 * Syllabus progress per assigned class/section/subject — the one counting
 * rule behind the Diary progress card and the Syllabus screen, so the two
 * can never disagree.
 *
 * A topic (syllabus chapter) counts as completed when its stored status is
 * completed, or when a Daily Log for the same class/section/subject names
 * that unit + topic as taught. Repeated logs of the same topic count once.
 * A subject with no syllabus topics has no percent — never a fake number.
 */

const norm = (v: string | null | undefined): string =>
  String(v ?? '').trim().replace(/\s+/g, ' ').toLowerCase();

const isStoredDone = (chapter: Pick<SyllabusChapter, 'status'>): boolean =>
  String(chapter.status ?? '').trim().toLowerCase() === 'completed';

/**
 * Units that belong to one assigned target. Legacy/curriculum rows may omit
 * class, section or subject labels; those are class-wide rows the backend
 * already scoped to this teacher, so a blank label matches — the same rule
 * the Syllabus screen has always used.
 */
export function unitsForTarget(
  units: readonly SyllabusUnit[],
  target: Pick<AssignedTarget, 'className' | 'sectionName' | 'subjectName'>
): SyllabusUnit[] {
  return units.filter((unit) => {
    const classMatches = !norm(unit.className) || norm(unit.className) === norm(target.className);
    const sectionMatches = !norm(unit.section) || !target.sectionName || norm(unit.section) === norm(target.sectionName);
    const subjectMatches = !norm(unit.subjectName) || !target.subjectName || norm(unit.subjectName) === norm(target.subjectName);
    return classMatches && sectionMatches && subjectMatches;
  });
}

type LogLike = Pick<
  ClassLogEntry,
  'date' | 'className' | 'section' | 'subject' | 'unitTitle' | 'chapterTitle' | 'topic' | 'completedTopics' | 'topicProgress'
>;

const logMatchesTarget = (log: LogLike, target: Pick<AssignedTarget, 'className' | 'sectionName' | 'subjectName'>): boolean => {
  if (norm(log.className) !== norm(target.className)) return false;
  if (target.subjectName && norm(log.subject) !== norm(target.subjectName)) return false;
  // A log with no section is class-wide; a section log only counts for its section.
  if (norm(log.section) && target.sectionName && norm(log.section) !== norm(target.sectionName)) return false;
  return true;
};

const isLogCompleted = (log: Pick<LogLike, 'topicProgress' | 'completedTopics'>): boolean =>
  log.topicProgress >= 100 || log.completedTopics.length > 0;

/** "unit|topic" keys a target's completed logs prove taught. */
export function taughtTopicKeys(
  logs: readonly LogLike[],
  target: Pick<AssignedTarget, 'className' | 'sectionName' | 'subjectName'>
): Set<string> {
  const out = new Set<string>();
  for (const log of logs) {
    if (!isLogCompleted(log) || !logMatchesTarget(log, target)) continue;
    const unit = norm(log.unitTitle);
    if (!unit) continue;
    for (const topic of [log.chapterTitle, ...log.completedTopics]) {
      const key = `${unit}|${norm(topic)}`;
      if (norm(topic)) out.add(key);
    }
  }
  return out;
}

export interface TargetProgress {
  key: string;
  /** "Class 1 A · English" */
  label: string;
  className: string;
  sectionName: string | null;
  subjectName: string | null;
  /** Total syllabus topics. 0 means no syllabus yet. */
  total: number;
  completed: number;
  /** Null when there is no syllabus — show "No syllabus yet", not 0%. */
  percentage: number | null;
  /** First unit that still has topics left, else the last unit, else null. */
  currentUnit: string | null;
  /** Latest topic logged as taught for this target. */
  lastTopic: string | null;
  /** First topic not yet completed, in syllabus order. */
  nextTopic: string | null;
}

export function targetProgress(
  target: AssignedTarget,
  units: readonly SyllabusUnit[],
  logs: readonly LogLike[]
): TargetProgress {
  const mine = unitsForTarget(units, target);
  const taught = taughtTopicKeys(logs, target);
  const chapterDone = (unit: SyllabusUnit, chapter: SyllabusChapter): boolean =>
    isStoredDone(chapter) || taught.has(`${norm(unit.title)}|${norm(chapter.title)}`);

  let total = 0;
  let completed = 0;
  let currentUnit: string | null = null;
  let nextTopic: string | null = null;
  for (const unit of mine) {
    for (const chapter of unit.chapters) {
      total += 1;
      if (chapterDone(unit, chapter)) {
        completed += 1;
      } else if (nextTopic === null) {
        nextTopic = chapter.title;
        currentUnit = unit.title;
      }
    }
  }
  if (currentUnit === null && mine.length > 0) currentUnit = mine[mine.length - 1]?.title ?? null;

  const lastLog = logs
    .filter((log) => isLogCompleted(log) && logMatchesTarget(log, target) && (log.topic.trim() || log.chapterTitle.trim()))
    .sort((a, b) => b.date.localeCompare(a.date))[0];

  return {
    key: target.key,
    label: target.label,
    className: target.className,
    sectionName: target.sectionName,
    subjectName: target.subjectName,
    total,
    completed,
    percentage: total > 0 ? Math.min(100, Math.round((completed / total) * 100)) : null,
    currentUnit,
    lastTopic: lastLog ? (lastLog.topic.trim() || lastLog.chapterTitle.trim()) : null,
    nextTopic,
  };
}

/** Progress for every teaching target, in assigned order. */
export function allTargetProgress(
  targets: readonly AssignedTarget[],
  units: readonly SyllabusUnit[],
  logs: readonly LogLike[]
): TargetProgress[] {
  return targets.filter((t) => t.teaches && t.subjectName).map((t) => targetProgress(t, units, logs));
}

export interface SetupItem {
  key: string;
  label: string;
  done: boolean;
}

/**
 * Teacher setup checklist for her own scope: syllabus added for every
 * assigned subject, students present in every class-teacher section.
 */
export function setupChecklist(
  progress: readonly TargetProgress[],
  classTeacherSections: readonly { label: string; studentCount: number }[]
): { items: SetupItem[]; percentage: number } {
  const items: SetupItem[] = [
    ...progress.map((p) => ({
      key: `syllabus-${p.key}`,
      label: p.label,
      done: p.total > 0,
    })),
    ...classTeacherSections.map((s, i) => ({
      key: `students-${i}-${s.label}`,
      label: s.label,
      done: s.studentCount > 0,
    })),
  ];
  const done = items.filter((i) => i.done).length;
  return {
    items,
    percentage: items.length > 0 ? Math.round((done / items.length) * 100) : 100,
  };
}

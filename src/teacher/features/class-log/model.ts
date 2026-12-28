import type { TimetablePeriod, TimetableSlot } from '@teacher/api/services/timetable.service';
import type { CurriculumUnit } from '@teacher/api/services/syllabus.service';
import { assignedTargets, classLabelOf, slotInAssignedScope, teachingTargets } from '@teacher/features/classes/roles';
import { buildDayPeriods, displayTime, findClassForSlot } from '@teacher/features/today/plan';
import type { SchoolClass } from '@teacher/types/models';
import { nowIST } from '@teacher/utils/date-ist';

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'] as const;

/** The timetable weekday name for `now` in IST (not the phone's timezone). */
export const istWeekdayName = (now: Date): string => WEEKDAYS[nowIST(now).weekday] ?? 'Sunday';

/** What a class log is about: one class, one section, one subject. Fixed once chosen; nothing is picked again. */
export type LogTarget = {
  key: string;
  /** Class name as the class log stores it, e.g. "Class 5". */
  className: string;
  section: string;
  /** "Class 5 A" */
  label: string;
  subject: string;
  /** Needed to read the curriculum; null when neither the slot nor the class list carries it. */
  subjectId: number | null;
  /** "09:00 - 09:45" for a period, null for "Other class". */
  time: string | null;
};

const norm = (value: string | null | undefined): string => (value ?? '').trim().toLowerCase();

const slotSubjectId = (slot: Pick<TimetableSlot, 'subjectId' | 'subject_id'>): number | null => slot.subjectId ?? slot.subject_id ?? null;

/** The subject id of `name` among the class's own subjects (by name, case-insensitive). */
const subjectIdFromClass = (c: SchoolClass | null, name: string): number | null =>
  c?.subject_list?.find((s) => norm(s.name) === norm(name))?.id ?? null;

/** Today's teaching periods of the teacher as log targets, in time order. Periods without a subject are left out. */
export function todaysTargets(
  slots: readonly TimetableSlot[],
  periods: readonly TimetablePeriod[],
  classes: readonly SchoolClass[],
  now: Date,
): LogTarget[] {
  const targets = assignedTargets(classes);
  return buildDayPeriods(slots, periods, istWeekdayName(now), classes.length > 0 ? targets : undefined).flatMap((period): LogTarget[] => {
    const { slot } = period;
    const subject = (slot.subject ?? '').trim();
    if (!subject) return [];
    if (classes.length > 0 && !slotInAssignedScope(slot, targets)) return [];
    const match = findClassForSlot(slot, classes);
    const className = (match?.name ?? slot.classLevel ?? '').trim();
    const section = (slot.section ?? '').trim();
    return [
      {
        key: `period-${period.id}`,
        className,
        section,
        label: classLabelOf({ name: className, section }) || '—',
        subject,
        subjectId: slotSubjectId(slot) ?? subjectIdFromClass(match, subject),
        time: `${displayTime(period.startTime)} - ${displayTime(period.endTime)}`,
      },
    ];
  });
}

/** Every assigned class/section/subject target, for "Other class". */
export function teachingPairs(classes: readonly SchoolClass[]): LogTarget[] {
  return teachingTargets(classes).map((target) => ({
    key: `pair-${target.key}`,
    className: target.className,
    section: target.sectionName ?? '',
    label: `${target.className}${target.sectionName ? ` ${target.sectionName}` : ''}`,
    subject: target.subjectName ?? '',
    subjectId: target.subjectId,
    time: null,
  })).filter((target) => target.subject.trim().length > 0);
}

export const isDone = (status: string): boolean => status === 'completed';

/** The unit to open first: the first one that still has topics not completed, else the first unit, else null. */
export function defaultUnitId(units: readonly CurriculumUnit[]): string | null {
  const open = units.find((u) => u.topics.some((t) => !isDone(t.status)));
  return (open ?? units[0])?.id ?? null;
}

/** Percentage of the unit's topics that will be completed once `ticked` are saved. */
export function unitProgress(unit: CurriculumUnit | null, ticked: ReadonlySet<string>): number {
  if (!unit || unit.topics.length === 0) return 0;
  const done = unit.topics.filter((t) => isDone(t.status) || ticked.has(t.id)).length;
  return Math.round((done / unit.topics.length) * 100);
}

/** The newly ticked topics (not already completed), in curriculum order. */
export function tickedTopics(units: readonly CurriculumUnit[], ticked: ReadonlySet<string>) {
  return units.flatMap((u) => u.topics.filter((t) => ticked.has(t.id) && !isDone(t.status)).map((t) => ({ ...t, unitTitle: u.title })));
}

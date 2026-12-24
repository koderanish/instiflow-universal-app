import type { ClassTeacherSection, SchoolClass } from '@teacher/types/models';

/**
 * Role rules. A class teacher marks attendance; a subject teacher writes class logs, sets homework and enters marks;
 * one person can be both. Fields the backend does not send yet are treated as "show the class" so an older
 * backend never hides a class from its teacher.
 */

/** Classes where the teacher teaches a subject (class log, homework, marks). */
export const teachingClasses = (classes: readonly SchoolClass[]): SchoolClass[] => classes.filter((c) => c.teaches !== false);

/** Whether `c` is a class (and section) this teacher is the class teacher of. */
export function isClassTeacherOf(c: SchoolClass): boolean {
  if (c.is_class_teacher === false) return false;
  // The backend lists her sections explicitly: that is authoritative.
  if (c.class_teacher_sections && c.class_teacher_sections.length > 0) return true;
  const sectionIds = c.class_teacher_section_ids;
  if (!sectionIds || sectionIds.length === 0) return true;
  const assigned = c.assigned_section_ids;
  // The row is a class or a section: it counts when its own id, or any section the teacher holds in it, is a class-teacher section.
  return sectionIds.includes(c.id) || assigned == null || assigned.some((id) => sectionIds.includes(id));
}

/** Classes where the teacher is the class teacher (attendance). */
export const classTeacherClasses = (classes: readonly SchoolClass[]): SchoolClass[] => classes.filter(isClassTeacherOf);

/** The sections of `c` the teacher is class teacher of (empty on an older backend or when she only teaches). */
export const classTeacherSectionsOf = (c: Pick<SchoolClass, 'class_teacher_sections'>): ClassTeacherSection[] => c.class_teacher_sections ?? [];

/**
 * Every section of the class, with role flags (she may teach / be class
 * teacher of only some). Prefers the backend `sections` list; on an older
 * backend falls back to her class-teacher sections. Display shows all —
 * permissions are enforced when she acts, not by hiding.
 */
export interface ClassSection {
  id: number;
  name: string;
  studentCount: number;
  classTeacher: boolean;
  teaches: boolean;
}

export function sectionsOfClass(c: Pick<SchoolClass, 'sections' | 'class_teacher_sections' | 'assigned_section_ids' | 'teaches'>): ClassSection[] {
  if (c.sections && c.sections.length > 0) {
    return c.sections.map((s) => ({ id: s.id, name: s.name, studentCount: s.student_count, classTeacher: s.class_teacher, teaches: s.teaches }));
  }
  const assigned = c.assigned_section_ids ?? null;
  return classTeacherSectionsOf(c).map((s) => ({
    id: s.id,
    name: s.name,
    studentCount: s.student_count,
    classTeacher: true,
    teaches: c.teaches === false ? false : assigned === null ? true : assigned.includes(s.id),
  }));
}

/** Whether she may publish this section (or, when sectionId is null, the whole class: every section with students must be hers). */
export function canPublishSection(c: Pick<SchoolClass, 'sections' | 'class_teacher_sections' | 'is_class_teacher'>, sectionId: number | null): boolean {
  if (sectionId !== null) return sectionsOfClass(c).some((s) => s.id === sectionId && s.classTeacher);
  if (c.sections && c.sections.length > 0) {
    const touched = c.sections.filter((s) => (s.class_teacher || s.teaches) && s.student_count > 0);
    const target = touched.length > 0 ? touched : c.sections.filter((s) => s.class_teacher || s.teaches);
    return target.length > 0 && target.every((s) => s.class_teacher);
  }
  return isClassTeacherOf(c as SchoolClass);
}

/**
 * Section targets for Marks cards: the sections she touches (teaches or class
 * teacher), or every section when she is class teacher. Falls back to one
 * whole-class target when sections are unknown (older backend).
 */
export function cardSections(
  c: Pick<SchoolClass, 'sections' | 'class_teacher_sections' | 'assigned_section_ids' | 'teaches'>,
  classTeacher: boolean
): { id: number | null; name: string | null }[] {
  const all = sectionsOfClass(c);
  if (all.length > 0) {
    const list = classTeacher ? all : all.filter((s) => s.teaches || s.classTeacher);
    return list.map((s) => ({ id: s.id, name: s.name }));
  }
  const teachesWhole = c.teaches !== false && (c.assigned_section_ids ?? null) === null;
  return classTeacher || teachesWhole ? [{ id: null, name: null }] : [];
}

/** "Class 1 · B": a class-teacher class is named by her section(s), never as the whole class. */
export function classCardTitle(c: SchoolClass): string {
  const sections = classTeacherSectionsOf(c);
  if (sections.length === 0 || !isClassTeacherOf(c)) return classLabelOf(c);
  return `${c.name} · ${sections.map((s) => s.name).join(', ')}`;
}

/**
 * The student count to show for a class card or hub: her section's count in the class-teacher view,
 * the whole class only when she covers all of it, otherwise null (never a misleading whole-class number).
 */
export function studentCountFor(c: SchoolClass, section: ClassTeacherSection | null = null): number | null {
  if (section) return section.student_count;
  const sections = classTeacherSectionsOf(c);
  if (sections.length > 0 && isClassTeacherOf(c)) return sections.reduce((sum, s) => sum + s.student_count, 0);
  if (c.teaches !== false && Array.isArray(c.assigned_section_ids)) return null;
  return c.students_count;
}

/** One place attendance is taken: a class, and the section of it when the backend tells us which. */
export type AttendanceTarget = { classId: number; sectionId: number | null; label: string };

/** Attendance targets: one per class-teacher section; an older backend gives one whole-class target per class. */
export function attendanceTargets(classes: readonly SchoolClass[]): AttendanceTarget[] {
  const out: AttendanceTarget[] = [];
  for (const c of classTeacherClasses(classes)) {
    const sections = classTeacherSectionsOf(c);
    if (sections.length === 0) out.push({ classId: c.id, sectionId: null, label: classLabelOf(c) });
    else for (const s of sections) out.push({ classId: c.id, sectionId: s.id, label: `${c.name} ${s.name}`.trim() });
  }
  return out;
}

/**
 * Which target is open. `wanted` is a deep link or a remembered pick. A strict (deep-linked) class the teacher
 * has no attendance in gives null, so another class is never used silently; a remembered pick falls back to the first.
 */
export function pickAttendanceTarget(
  targets: readonly AttendanceTarget[],
  wanted: { classId: number | null; sectionId: number | null },
  strict: boolean,
): AttendanceTarget | null {
  if (wanted.classId !== null) {
    const sameClass = targets.filter((t) => t.classId === wanted.classId);
    const exact = sameClass.find((t) => t.sectionId === wanted.sectionId) ?? sameClass[0];
    if (exact) return exact;
    if (strict) return null;
  }
  return targets[0] ?? null;
}

/** "Class 5 A". */
export const classLabelOf = (c: Pick<SchoolClass, 'name' | 'section'>): string => `${c.name}${c.section ? ` ${c.section}` : ''}`;

/** The subject names the teacher takes in `c`, from `subject_list` first, then `subjects`. */
export const subjectNamesOf = (c: Pick<SchoolClass, 'subjects' | 'subject_list'>): string[] => {
  const names = c.subject_list && c.subject_list.length > 0 ? c.subject_list.map((s) => s.name) : (c.subjects ?? []);
  return names.filter((n) => n.trim().length > 0);
};

export type RoleBadge = { key: 'classTeacher' | 'subjects'; tone: 'primary' | 'neutral'; label: string };

type Translate = (key: 'classes.badge.classTeacher' | 'classes.badge.classTeacherSection' | 'classes.badge.subjects', values?: Record<string, string | number>) => string;

/** The role badges for one class: "Class teacher" (with its section) and/or "Subject: Maths, Science". */
export function roleBadgesFor(c: SchoolClass, t: Translate): RoleBadge[] {
  const badges: RoleBadge[] = [];
  const explicit = c.is_class_teacher === true;
  if (explicit && isClassTeacherOf(c)) {
    const named = classTeacherSectionsOf(c).map((s) => s.name).join(', ');
    const sectionName = named || ((c.class_teacher_section_ids?.length ?? 0) > 0 && c.section ? c.section : '');
    badges.push({
      key: 'classTeacher',
      tone: 'primary',
      label: sectionName ? t('classes.badge.classTeacherSection', { section: sectionName }) : t('classes.badge.classTeacher'),
    });
  }
  const names = c.teaches === false ? [] : subjectNamesOf(c);
  if (names.length > 0) badges.push({ key: 'subjects', tone: 'neutral', label: t('classes.badge.subjects', { names: names.join(', ') }) });
  return badges;
}

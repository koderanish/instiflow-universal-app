import type { ClassTeacherSection, SchoolClass } from '@teacher/types/models';

/**
 * Canonical teacher assignment scope. One source — GET /teachers/me/classes —
 * expanded once into assigned targets, and every chooser (Today summary,
 * Attendance, Homework, Marks, Diary, Syllabus, Students/My Classes,
 * Timetable entry) derives from these helpers so screens can never disagree
 * about which class/section/subject is hers.
 *
 * Fail closed: a class counts only when the backend explicitly flags it
 * (`teaches` / `is_class_teacher` true, a flagged section, or a listed
 * class-teacher section). Missing role fields never promote a subject-only
 * class into attendance, and unflagged sections are never offered.
 */

/** Explicit subject-teaching flag for the class (any section). */
export function teachesClass(c: SchoolClass): boolean {
  if (c.teaches === false) return false;
  if (c.teaches === true) return true;
  return (c.sections ?? []).some((s) => s.teaches);
}

/** Classes where the teacher teaches a subject (class log, homework, marks). */
export const teachingClasses = (classes: readonly SchoolClass[]): SchoolClass[] => classes.filter(teachesClass);

/** Whether `c` is a class (and section) this teacher is the class teacher of. */
export function isClassTeacherOf(c: SchoolClass): boolean {
  if (c.is_class_teacher === false) return false;
  if (c.is_class_teacher === true) return true;
  if ((c.class_teacher_sections ?? []).length > 0) return true;
  return (c.sections ?? []).some((s) => s.class_teacher);
}

/** Classes where the teacher is the class teacher (attendance). */
export const classTeacherClasses = (classes: readonly SchoolClass[]): SchoolClass[] => classes.filter(isClassTeacherOf);

/** The sections of `c` the teacher is class teacher of. */
export const classTeacherSectionsOf = (c: Pick<SchoolClass, 'class_teacher_sections'>): ClassTeacherSection[] =>
  c.class_teacher_sections ?? [];

export interface ClassSection {
  id: number;
  name: string;
  studentCount: number;
  classTeacher: boolean;
  teaches: boolean;
}

/**
 * Sections of the class that are hers (teaches or class teacher), with role
 * flags. Unassigned sections are never listed. A section also counts when
 * the payload names it in `assigned_section_ids` or `class_teacher_sections`
 * even if its own flags are missing, so one inconsistent flag cannot hide
 * her section from every screen. On a payload without section detail,
 * falls back to her class-teacher sections.
 */
export function sectionsOfClass(
  c: Pick<SchoolClass, 'sections' | 'class_teacher_sections' | 'assigned_section_ids' | 'teaches' | 'is_class_teacher'>,
): ClassSection[] {
  if (c.sections && c.sections.length > 0) {
    const assigned = c.assigned_section_ids ?? null;
    const ctIds = new Set(classTeacherSectionsOf(c).map((s) => s.id));
    return c.sections
      .filter((s) => s.teaches || s.class_teacher || ctIds.has(s.id) || (assigned !== null && assigned.includes(s.id)))
      .map((s) => ({
        id: s.id,
        name: s.name,
        studentCount: s.student_count,
        classTeacher: s.class_teacher || ctIds.has(s.id),
        teaches: s.teaches || (assigned !== null && assigned.includes(s.id)),
      }));
  }
  const assigned = c.assigned_section_ids ?? null;
  return classTeacherSectionsOf(c).map((s) => ({
    id: s.id,
    name: s.name,
    studentCount: s.student_count,
    classTeacher: true,
    teaches: c.teaches === true && (assigned === null || assigned.includes(s.id)),
  }));
}

/** Whether she may publish this section (or, when sectionId is null, the whole class). */
export function canPublishSection(
  c: Pick<SchoolClass, 'sections' | 'class_teacher_sections' | 'is_class_teacher'>,
  sectionId: number | null,
): boolean {
  if (sectionId !== null) {
    return (
      sectionsOfClass(c).some((s) => s.id === sectionId && s.classTeacher) ||
      classTeacherSectionsOf(c).some((s) => s.id === sectionId)
    );
  }
  if (c.sections && c.sections.length > 0) {
    // Whole-class publish touches every section with students, hers or not.
    const withStudents = c.sections.filter((s) => s.student_count > 0);
    const touched = withStudents.length > 0 ? withStudents : c.sections;
    return touched.length > 0 && touched.every((s) => s.class_teacher);
  }
  return isClassTeacherOf(c as SchoolClass) && classTeacherSectionsOf(c).length === 0;
}

/**
 * Section targets for Marks cards: only her sections (teaches or class
 * teacher). A class teacher of 1 A never gets a 1 B card. Falls back to one
 * whole-class target only when the payload carries no section detail and the
 * grant is class-wide.
 */
export function cardSections(
  c: SchoolClass,
): { id: number | null; name: string | null }[] {
  const mine = sectionsOfClass(c);
  if (mine.length > 0) return mine.map((s) => ({ id: s.id, name: s.name }));
  if ((c.sections ?? []).length > 0) return [];
  const assigned = c.assigned_section_ids ?? null;
  if (Array.isArray(assigned) && assigned.length > 0) {
    const names = new Map(classTeacherSectionsOf(c).map((s) => [s.id, s.name]));
    return assigned.map((id) => ({ id, name: names.get(id) ?? null }));
  }
  return teachesClass(c) || isClassTeacherOf(c) ? [{ id: null, name: null }] : [];
}

/** "Class 1 · A": a class-teacher class is named by her section(s), never as the whole class. */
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
  if (teachesClass(c) && Array.isArray(c.assigned_section_ids)) return null;
  return c.students_count;
}

/** One place attendance is taken: a class, and the section of it when the backend tells us which. */
export type AttendanceTarget = { classId: number; sectionId: number | null; label: string };

/** Attendance targets: one per class-teacher section; whole class only for an explicit class-wide CT grant. */
export function attendanceTargets(classes: readonly SchoolClass[]): AttendanceTarget[] {
  const out: AttendanceTarget[] = [];
  for (const c of classTeacherClasses(classes)) {
    const flagged = (c.sections ?? []).filter((s) => s.class_teacher);
    const sections = flagged.length > 0 ? flagged : classTeacherSectionsOf(c);
    if (sections.length > 0) {
      for (const s of sections) out.push({ classId: c.id, sectionId: s.id, label: `${c.name} ${s.name}`.trim() });
    } else if ((c.sections ?? []).length === 0) {
      out.push({ classId: c.id, sectionId: null, label: classLabelOf(c) });
    }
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

/** One canonical assigned place: class + section + subject + role. */
export interface AssignedTarget {
  classId: number;
  className: string;
  sectionId: number | null;
  sectionName: string | null;
  subjectId: number | null;
  subjectName: string | null;
  isClassTeacher: boolean;
  teaches: boolean;
  /** "Class 1 A · English" (subject omitted for a class-teacher-only target). */
  label: string;
  /** Stable chooser key. */
  key: string;
}

const targetLabel = (className: string, sectionName: string | null, subjectName: string | null): string =>
  [`${className}${sectionName ? ` ${sectionName}` : ''}`, subjectName].filter(Boolean).join(' · ');

/**
 * Every assigned target from the canonical classes payload. Teaching targets
 * expand subject × taught section; a class-teacher section she does not teach
 * in still appears once (subject null) so My Classes/Students can reach it.
 * A section counts as taught when its own flag says so, when the subject
 * grant is class-wide, or when the section is named in
 * `assigned_section_ids` — one missing flag must not erase her assignment.
 */
export function assignedTargets(classes: readonly SchoolClass[]): AssignedTarget[] {
  const out: AssignedTarget[] = [];
  const seen = new Set<string>();
  const push = (t: Omit<AssignedTarget, 'label' | 'key'>) => {
    const key = `${t.classId}:${t.sectionId ?? 0}:${t.subjectId ?? 0}`;
    if (seen.has(key)) return;
    seen.add(key);
    out.push({ ...t, key, label: targetLabel(t.className, t.sectionName, t.subjectName) });
  };
  for (const c of classes) {
    const teaches = teachesClass(c);
    const classTeacher = isClassTeacherOf(c);
    if (!teaches && !classTeacher) continue;
    const subjects = (c.subject_list ?? []).filter((s) => s.name?.trim());
    const sections = sectionsOfClass(c);
    const sectionList: { id: number | null; name: string | null; classTeacher: boolean; teaches: boolean }[] =
      sections.length > 0
        ? sections.map((s) => ({ id: s.id, name: s.name, classTeacher: s.classTeacher, teaches: s.teaches }))
        : (c.sections ?? []).length > 0
          ? []
          : [{ id: null, name: null, classTeacher, teaches }];
    const assignedIds = c.assigned_section_ids ?? null;
    for (const sec of sectionList) {
      const secTeaches =
        teaches &&
        (sec.teaches ||
          sections.length === 0 ||
          assignedIds === null ||
          (sec.id !== null && assignedIds.includes(sec.id)));
      if (secTeaches) {
        if (subjects.length > 0) {
          for (const sub of subjects) {
            push({
              classId: c.id, className: c.name, sectionId: sec.id, sectionName: sec.name,
              subjectId: sub.id, subjectName: sub.name, isClassTeacher: sec.classTeacher, teaches: true,
            });
          }
        } else {
          push({
            classId: c.id, className: c.name, sectionId: sec.id, sectionName: sec.name,
            subjectId: null, subjectName: subjectNamesOf(c)[0] ?? null, isClassTeacher: sec.classTeacher, teaches: true,
          });
        }
      } else if (sec.classTeacher) {
        push({
          classId: c.id, className: c.name, sectionId: sec.id, sectionName: sec.name,
          subjectId: null, subjectName: null, isClassTeacher: true, teaches: false,
        });
      }
    }
  }
  return out;
}

/** Targets she teaches a subject in (homework, diary, syllabus, marks). */
export const teachingTargets = (classes: readonly SchoolClass[]): AssignedTarget[] =>
  assignedTargets(classes).filter((t) => t.teaches);

export interface AssignedClassGroup {
  key: string;
  classId: number;
  className: string;
  sectionId: number | null;
  sectionName: string | null;
  /** "Class 1 A" */
  label: string;
  isClassTeacher: boolean;
  /** Subjects taught in this class/section, in assignment order. */
  subjects: string[];
  /** "Class teacher · English, Mathematics" */
  subtitle: string;
  targets: AssignedTarget[];
}

/**
 * My Classes grouping: one card per class+section, subjects listed inside.
 * A teacher with English + Mathematics in 1 A and 1 B sees two cards, not
 * four — the count is classes/sections, never subject assignments.
 */
export function groupAssignedTargets(targets: readonly AssignedTarget[]): AssignedClassGroup[] {
  const groups: AssignedClassGroup[] = [];
  const byKey = new Map<string, AssignedClassGroup>();
  for (const target of targets) {
    const key = `${target.classId}:${target.sectionId ?? 0}`;
    let group = byKey.get(key);
    if (!group) {
      group = {
        key,
        classId: target.classId,
        className: target.className,
        sectionId: target.sectionId,
        sectionName: target.sectionName,
        label: `${target.className}${target.sectionName ? ` ${target.sectionName}` : ''}`,
        isClassTeacher: false,
        subjects: [],
        subtitle: '',
        targets: [],
      };
      byKey.set(key, group);
      groups.push(group);
    }
    group.targets.push(target);
    if (target.isClassTeacher) group.isClassTeacher = true;
    const subject = target.subjectName?.trim();
    if (subject && !group.subjects.some((s) => s.toLowerCase() === subject.toLowerCase())) {
      group.subjects.push(subject);
    }
  }
  for (const group of groups) {
    const role = group.isClassTeacher ? 'Class teacher' : 'Subject teacher';
    group.subtitle = group.subjects.length > 0 ? `${role} · ${group.subjects.join(', ')}` : role;
  }
  return groups;
}

/** Human summary lines for Today/Profile: "Class 1 A · Class teacher · English, Mathematics". */
export function assignedSummary(classes: readonly SchoolClass[]): string[] {
  return groupAssignedTargets(assignedTargets(classes)).map((g) => `${g.label} · ${g.subtitle}`);
}

export type RoleBadge = { key: 'classTeacher' | 'subjects' | 'sectionRole'; tone: 'primary' | 'neutral'; label: string };

type Translate = (
  key:
    | 'classes.badge.classTeacher'
    | 'classes.badge.classTeacherSection'
    | 'classes.badge.subjectTeacher'
    | 'classes.badge.subjectTeacherSection'
    | 'classes.badge.subjects',
  values?: Record<string, string | number>,
) => string;

/** The role badges for one class: "Class teacher" (with its section) and/or "Subject: Maths, Science". */
export function roleBadgesFor(c: SchoolClass, t: Translate): RoleBadge[] {
  const badges: RoleBadge[] = [];
  if (isClassTeacherOf(c)) {
    const named = classTeacherSectionsOf(c).map((s) => s.name).join(', ');
    const flagged = (c.sections ?? []).filter((s) => s.class_teacher).map((s) => s.name).join(', ');
    const sectionName = named || flagged || (c.class_teacher_section_ids?.length ? c.section ?? '' : '');
    badges.push({
      key: 'classTeacher',
      tone: 'primary',
      label: sectionName ? t('classes.badge.classTeacherSection', { section: sectionName }) : t('classes.badge.classTeacher'),
    });
  }
  const names = teachesClass(c) ? subjectNamesOf(c) : [];
  if (names.length > 0) badges.push({ key: 'subjects', tone: 'neutral', label: t('classes.badge.subjects', { names: names.join(', ') }) });
  return badges;
}

/** Badge for the tapped section only: 1 B says Subject teacher, never the 1 A class-teacher badge. */
export function sectionRoleBadgeFor(group: AssignedClassGroup, t: Translate): RoleBadge {
  const section = group.sectionName?.trim();
  const label = group.isClassTeacher
    ? section
      ? t('classes.badge.classTeacherSection', { section })
      : t('classes.badge.classTeacher')
    : section
      ? t('classes.badge.subjectTeacherSection', { section })
      : t('classes.badge.subjectTeacher');
  return { key: 'sectionRole', tone: group.isClassTeacher ? 'primary' : 'neutral', label };
}

/** "Class 1 A · Class 9 B" — class-teacher sections only, for the Add Students setup card. */
export function classTeacherSummary(classes: readonly SchoolClass[]): string {
  return classTeacherTargets(classes)
    .map((target) => `${target.className} ${target.sectionName}`)
    .join(' · ');
}

/**
 * First teaching target for a class hub preset. A named section matches
 * exactly — Class Log from the 1 B hub presets 1 B English, never 1 A.
 */
export function presetTeachingTarget(
  targets: readonly AssignedTarget[],
  classId: number | null,
  sectionId: number | null,
): AssignedTarget | undefined {
  if (classId === null || !Number.isInteger(classId)) return undefined;
  return targets.find(
    (target) =>
      target.teaches &&
      target.classId === classId &&
      (sectionId === null || target.sectionId === sectionId),
  );
}

export interface ClassTeacherTarget {
  classId: number;
  className: string;
  sectionId: number;
  sectionName: string;
}

/**
 * Sections she is class teacher of, from canonical assigned targets.
 * Deriving from class_teacher_sections alone hid Add Student whenever
 * that list was absent while sections[].class_teacher was set; assigned
 * targets already merge both signals, so every screen uses this.
 */
export function classTeacherTargets(classes: readonly SchoolClass[]): ClassTeacherTarget[] {
  const out: ClassTeacherTarget[] = [];
  const seen = new Set<string>();
  for (const target of assignedTargets(classes)) {
    if (!target.isClassTeacher || target.sectionId === null || !target.sectionName) continue;
    const key = `${target.classId}:${target.sectionId}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({
      classId: target.classId,
      className: target.className,
      sectionId: target.sectionId,
      sectionName: target.sectionName,
    });
  }
  return out;
}

/**
 * The grouped class card that was tapped. A named section that is not
 * hers returns null (fail closed) — never the first/class-teacher
 * section, which opened Class 1 A students under a Class 1 B heading.
 */
export function pickClassGroup(
  groups: readonly AssignedClassGroup[],
  wantedSectionId: number | null,
): AssignedClassGroup | null {
  if (wantedSectionId === null) return groups[0] ?? null;
  if (!Number.isInteger(wantedSectionId)) return null;
  return groups.find((g) => g.sectionId === wantedSectionId) ?? null;
}

const normScopeText = (value: string | null | undefined): string =>
  String(value ?? '').trim().replace(/\s+/g, ' ').toLowerCase();

/** "Class 9", "9" and "Grade 9" name the same class; "Section B" and "B" the same section. */
const normClassName = (value: string | null | undefined): string =>
  normScopeText(value).replace(/^(class|grade|std\.?|standard)\s+/, '');
const normSectionName = (value: string | null | undefined): string =>
  normScopeText(value).replace(/^section\s+/, '');

/** Subject spellings schools actually use for the same subject. */
const SUBJECT_ALIASES: Record<string, string> = {
  maths: 'mathematics',
  math: 'mathematics',
  sst: 'social science',
  'social studies': 'social science',
  evs: 'environmental studies',
};
const normSubjectName = (value: string | null | undefined): string => {
  const name = normScopeText(value);
  return SUBJECT_ALIASES[name] ?? name;
};

/** A real id only: 0, "" and null are missing, never a row identity. */
const scopeId = (value: number | string | null | undefined): number | null => {
  if (value === null || value === undefined || (typeof value === 'string' && value.trim() === '')) return null;
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : null;
};

export interface SlotScopeRef {
  classId?: number | string | null;
  class_id?: number | string | null;
  sectionId?: number | string | null;
  section_id?: number | string | null;
  subjectId?: number | string | null;
  subject_id?: number | string | null;
  classLevel?: string | null;
  section?: string | null;
  subject?: string | null;
}

/**
 * True when a timetable slot is inside the canonical assigned targets.
 * Used by Today, Diary and Timetable so a stale/other-teacher slot can never
 * widen scope beyond /teachers/me/classes. Matching is by id OR by exact
 * normalized class+section+subject names: duplicate class/section/subject
 * rows (same name, different id) must not hide her own period, while a
 * different class, section or subject name still fails closed. A class-wide
 * target (section null) covers its sections; a class-teacher target covers
 * any subject in her section.
 */
export function slotInAssignedScope(slot: SlotScopeRef, targets: readonly AssignedTarget[]): boolean {
  const slotClassId = scopeId(slot.classId ?? slot.class_id);
  const slotSectionId = scopeId(slot.sectionId ?? slot.section_id);
  const slotSubjectId = scopeId(slot.subjectId ?? slot.subject_id);
  return targets.some((target) => {
    const classMatches =
      (slotClassId !== null && target.classId === slotClassId) ||
      (normClassName(slot.classLevel) !== '' && normClassName(target.className) === normClassName(slot.classLevel));
    if (!classMatches) return false;
    const sectionMatches =
      target.sectionId === null ||
      (slotSectionId !== null && target.sectionId === slotSectionId) ||
      (normSectionName(slot.section) !== '' && normSectionName(target.sectionName) === normSectionName(slot.section)) ||
      (slotSectionId === null && normSectionName(slot.section) === '');
    if (!sectionMatches) return false;
    if (!target.teaches || target.subjectId === null) {
      // Class-teacher target: any subject in her section. A name-only
      // teaching target still requires that subject name.
      if (target.teaches && target.subjectName) {
        return normSubjectName(slot.subject) !== '' && normSubjectName(target.subjectName) === normSubjectName(slot.subject);
      }
      return true;
    }
    if (slotSubjectId !== null && target.subjectId === slotSubjectId) return true;
    return normSubjectName(slot.subject) !== '' && normSubjectName(target.subjectName) === normSubjectName(slot.subject);
  });
}

import type { Exam, SchoolClass } from '@teacher/types/models';

/**
 * Postgres BIGINT ids arrive as JSON strings ("2") from several endpoints. Screens compare ids with numbers
 * (route params are parsed to numbers), so a string id silently fails every `includes`/`===` check. Every id
 * that enters the app through these services is turned into a number here, once, at the boundary.
 */

const toId = (value: unknown): number => Number(value);

const toIds = (value: unknown): number[] =>
  Array.isArray(value) ? value.map(toId).filter((n) => Number.isFinite(n)) : [];

export function normalizeClass(raw: SchoolClass): SchoolClass {
  const c: SchoolClass = { ...raw, id: toId(raw.id) };
  if (raw.students_count != null) c.students_count = Number(raw.students_count);
  if (raw.assigned_section_ids !== undefined) {
    c.assigned_section_ids = raw.assigned_section_ids === null ? null : toIds(raw.assigned_section_ids);
  }
  if (raw.class_teacher_section_ids !== undefined) c.class_teacher_section_ids = toIds(raw.class_teacher_section_ids);
  if (raw.subject_list !== undefined) c.subject_list = raw.subject_list.map((s) => ({ ...s, id: toId(s.id) }));
  if (raw.sections !== undefined) {
    c.sections = raw.sections.map((s) => ({ ...s, id: toId(s.id), student_count: Number(s.student_count ?? 0) }));
  }
  if (raw.class_teacher_sections !== undefined) {
    c.class_teacher_sections = raw.class_teacher_sections.map((s) => ({
      ...s,
      id: toId(s.id),
      student_count: Number(s.student_count ?? 0),
    }));
  }
  return c;
}

export function normalizeExam(raw: Exam): Exam {
  return {
    ...raw,
    id: toId(raw.id),
    academic_year_id: raw.academic_year_id == null ? raw.academic_year_id : toId(raw.academic_year_id),
  };
}

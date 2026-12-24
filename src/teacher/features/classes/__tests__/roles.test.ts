import type { SchoolClass } from '@teacher/types/models';
import { attendanceTargets, canPublishSection, cardSections, classCardTitle, classLabelOf, classTeacherClasses, classTeacherSectionsOf, pickAttendanceTarget, sectionsOfClass, studentCountFor, isClassTeacherOf, roleBadgesFor, subjectNamesOf, teachingClasses } from '../roles';

const cls = (id: number, extra: Partial<SchoolClass> = {}): SchoolClass => ({
  id, name: `Class ${id}`, section: 'A', code: null, level: null, students_count: null, status: null, ...extra,
});

describe('teachingClasses', () => {
  it('keeps classes unless the backend says the teacher does not teach there', () => {
    const list = [cls(1), cls(2, { teaches: true }), cls(3, { teaches: false })];
    expect(teachingClasses(list).map((c) => c.id)).toEqual([1, 2]);
  });
});

describe('classTeacherClasses', () => {
  it('shows every class while the backend sends no role fields', () => {
    expect(classTeacherClasses([cls(1), cls(2)]).map((c) => c.id)).toEqual([1, 2]);
  });
  it('keeps only the classes flagged as class teacher', () => {
    const list = [cls(1, { is_class_teacher: true }), cls(2, { is_class_teacher: false }), cls(3)];
    expect(classTeacherClasses(list).map((c) => c.id)).toEqual([1, 3]);
  });
  it('narrows to the class-teacher sections when they are listed', () => {
    const list = [
      cls(1, { is_class_teacher: true, class_teacher_section_ids: [11], assigned_section_ids: [10, 11] }),
      cls(2, { is_class_teacher: true, class_teacher_section_ids: [11], assigned_section_ids: [20] }),
      cls(3, { is_class_teacher: true, class_teacher_section_ids: [11], assigned_section_ids: null }),
      cls(11, { is_class_teacher: true, class_teacher_section_ids: [11] }),
    ];
    expect(classTeacherClasses(list).map((c) => c.id)).toEqual([1, 3, 11]);
  });
  it('treats an empty section list as the whole class', () => {
    expect(isClassTeacherOf(cls(1, { is_class_teacher: true, class_teacher_section_ids: [] }))).toBe(true);
  });
  it('an empty result stays empty (no silent fallback to all classes)', () => {
    expect(classTeacherClasses([cls(1, { is_class_teacher: false })])).toEqual([]);
  });
});

describe('labels', () => {
  it('formats class and section', () => {
    expect(classLabelOf({ name: 'Class 5', section: 'B' })).toBe('Class 5 B');
    expect(classLabelOf({ name: 'Class 5', section: null })).toBe('Class 5');
  });
  it('lists subject names from subject_list or subjects', () => {
    expect(subjectNamesOf({ subjects: ['Maths'], subject_list: [{ id: 1, name: 'Science' }] })).toEqual(['Science']);
    expect(subjectNamesOf({ subjects: ['Maths', ' '] })).toEqual(['Maths']);
    expect(subjectNamesOf({})).toEqual([]);
  });
});

describe('roleBadgesFor', () => {
  const t = (key: string, values?: Record<string, string | number>) => `${key}|${JSON.stringify(values ?? {})}`;
  it('shows class teacher and subjects', () => {
    const badges = roleBadgesFor(cls(1, { is_class_teacher: true, subjects: ['Maths', 'Science'] }), t);
    expect(badges.map((b) => b.key)).toEqual(['classTeacher', 'subjects']);
    expect(badges[1]?.label).toContain('Maths, Science');
  });
  it('adds the section when class-teacher sections are listed', () => {
    const badges = roleBadgesFor(cls(1, { is_class_teacher: true, class_teacher_section_ids: [1], section: 'B' }), t);
    expect(badges[0]?.label).toContain('classTeacherSection');
    expect(badges[0]?.label).toContain('"B"');
  });
  it('shows nothing the backend did not say', () => {
    expect(roleBadgesFor(cls(1), t)).toEqual([]);
    expect(roleBadgesFor(cls(1, { is_class_teacher: true, teaches: false, subjects: ['Maths'] }), t).map((b) => b.key)).toEqual(['classTeacher']);
  });
});

const sec = (id: number, name: string, student_count: number) => ({ id, name, student_count });

describe('section view', () => {
  const classOne = cls(1, { name: 'Class 1', section: null, students_count: 120, is_class_teacher: true, teaches: false, class_teacher_section_ids: [11], class_teacher_sections: [sec(11, 'B', 30)] });

  it('names a class-teacher class by her section and counts only that section', () => {
    expect(classCardTitle(classOne)).toBe('Class 1 · B');
    expect(studentCountFor(classOne)).toBe(30);
    expect(studentCountFor(classOne, sec(11, 'B', 30))).toBe(30);
    expect(classTeacherSectionsOf(cls(2))).toEqual([]);
  });
  it('keeps the plain label and whole-class count on an older backend', () => {
    const old = cls(3, { name: 'Class 3', section: 'A', students_count: 40, is_class_teacher: true });
    expect(classCardTitle(old)).toBe('Class 3 A');
    expect(studentCountFor(old)).toBe(40);
  });
  it('does not show the whole-class number when she teaches only some sections', () => {
    expect(studentCountFor(cls(4, { students_count: 120, teaches: true, assigned_section_ids: [10] }))).toBeNull();
    expect(studentCountFor(cls(4, { students_count: 120, teaches: true, assigned_section_ids: null }))).toBe(120);
  });
  it('keeps attendance for a class-teacher section even when she teaches a different section of that class', () => {
    const both = cls(5, { is_class_teacher: true, class_teacher_section_ids: [51], assigned_section_ids: [50], class_teacher_sections: [sec(51, 'B', 20)] });
    expect(isClassTeacherOf(both)).toBe(true);
  });
  it('never offers attendance when is_class_teacher is false', () => {
    expect(attendanceTargets([cls(6, { is_class_teacher: false, class_teacher_sections: [sec(61, 'A', 5)] })])).toEqual([]);
  });
  it('builds one attendance target per section, or one per class on an older backend', () => {
    const two = cls(7, { name: 'Class 7', is_class_teacher: true, class_teacher_sections: [sec(71, 'A', 5), sec(72, 'B', 6)] });
    expect(attendanceTargets([two, classOne, cls(8, { name: 'Class 8', section: 'C' })])).toEqual([
      { classId: 7, sectionId: 71, label: 'Class 7 A' },
      { classId: 7, sectionId: 72, label: 'Class 7 B' },
      { classId: 1, sectionId: 11, label: 'Class 1 B' },
      { classId: 8, sectionId: null, label: 'Class 8 C' },
    ]);
  });
  it('picks the wanted target, defaults to the first, and never swaps a deep-linked class silently', () => {
    const targets = [
      { classId: 7, sectionId: 71, label: 'Class 7 A' },
      { classId: 7, sectionId: 72, label: 'Class 7 B' },
      { classId: 1, sectionId: 11, label: 'Class 1 B' },
    ];
    expect(pickAttendanceTarget(targets, { classId: 7, sectionId: 72 }, true)?.label).toBe('Class 7 B');
    expect(pickAttendanceTarget(targets, { classId: 7, sectionId: null }, true)?.label).toBe('Class 7 A');
    expect(pickAttendanceTarget(targets, { classId: null, sectionId: null }, false)?.label).toBe('Class 7 A');
    expect(pickAttendanceTarget(targets, { classId: 99, sectionId: null }, false)?.label).toBe('Class 7 A');
    expect(pickAttendanceTarget(targets, { classId: 99, sectionId: null }, true)).toBeNull();
    expect(pickAttendanceTarget([], { classId: null, sectionId: null }, false)).toBeNull();
  });
  it('shows the section names in the class teacher badge', () => {
    const t = (key: string, values?: Record<string, string | number>) => `${key}|${JSON.stringify(values ?? {})}`;
    expect(roleBadgesFor(classOne, t)[0]?.label).toContain('"B"');
  });
});

describe('sectionsOfClass', () => {
  const withSections = cls(2, {
    sections: [
      { id: 15, name: 'Section A', student_count: 1, class_teacher: true, teaches: true },
      { id: 16, name: 'Section B', student_count: 0, class_teacher: false, teaches: false },
    ],
  });
  it('lists every section of the class, with flags', () => {
    expect(sectionsOfClass(withSections).map((s) => s.id)).toEqual([15, 16]);
    expect(sectionsOfClass(withSections)[0]).toMatchObject({ name: 'Section A', classTeacher: true });
    expect(sectionsOfClass(withSections)[1]).toMatchObject({ name: 'Section B', classTeacher: false, teaches: false });
  });
  it('falls back to class-teacher sections on an older backend', () => {
    const old = cls(2, { teaches: true, assigned_section_ids: null, class_teacher_sections: [sec(15, 'Section A', 1)] });
    expect(sectionsOfClass(old).map((s) => s.id)).toEqual([15]);
    expect(sectionsOfClass(cls(3))).toEqual([]);
  });
});

describe('cardSections', () => {
  const two = cls(2, {
    is_class_teacher: true,
    teaches: true,
    assigned_section_ids: [15],
    sections: [
      { id: 15, name: 'Section A', student_count: 1, class_teacher: true, teaches: true },
      { id: 16, name: 'Section B', student_count: 0, class_teacher: false, teaches: false },
    ],
  });
  it('gives everything to the class teacher, touched sections to subject teachers', () => {
    expect(cardSections(two, true).map((s) => s.id)).toEqual([15, 16]);
    expect(cardSections(two, false).map((s) => s.id)).toEqual([15]);
  });
  it('falls back to one whole-class card when sections are unknown', () => {
    expect(cardSections(cls(3, { teaches: true, assigned_section_ids: null }), false)).toEqual([{ id: null, name: null }]);
    expect(cardSections(cls(4, { teaches: true, assigned_section_ids: [10] }), false)).toEqual([]);
  });
});

describe('canPublishSection', () => {
  const two = cls(2, {
    is_class_teacher: true,
    sections: [
      { id: 15, name: 'Section A', student_count: 1, class_teacher: true, teaches: true },
      { id: 16, name: 'Section B', student_count: 0, class_teacher: false, teaches: false },
    ],
  });
  it('allows her own section only', () => {
    expect(canPublishSection(two, 15)).toBe(true);
    expect(canPublishSection(two, 16)).toBe(false);
  });
  it('allows the whole class when every section with students is hers', () => {
    expect(canPublishSection(two, null)).toBe(true);
    const busy = cls(3, {
      is_class_teacher: true,
      sections: [
        { id: 25, name: 'Section A', student_count: 2, class_teacher: true, teaches: true },
        { id: 26, name: 'Section B', student_count: 3, class_teacher: false, teaches: true },
      ],
    });
    expect(canPublishSection(busy, null)).toBe(false);
    expect(canPublishSection(busy, 25)).toBe(true);
  });
});

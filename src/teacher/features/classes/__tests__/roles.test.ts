import type { SchoolClass } from '@teacher/types/models';
import { assignedSummary, assignedTargets, groupAssignedTargets, attendanceTargets, canPublishSection, cardSections, classCardTitle, classLabelOf, classTeacherClasses, classTeacherSectionsOf, classTeacherSummary, classTeacherTargets, pickClassGroup, presetTeachingTarget, sectionRoleBadgeFor, pickAttendanceTarget, sectionsOfClass, studentCountFor, isClassTeacherOf, roleBadgesFor, subjectNamesOf, teachingClasses, teachingTargets } from '../roles';

const cls = (id: number, extra: Partial<SchoolClass> = {}): SchoolClass => ({
  id, name: `Class ${id}`, section: 'A', code: null, level: null, students_count: null, status: null, ...extra,
});

describe('teachingClasses', () => {
  it('keeps only classes the backend explicitly flags as taught (fail closed)', () => {
    const list = [cls(1), cls(2, { teaches: true }), cls(3, { teaches: false })];
    expect(teachingClasses(list).map((c) => c.id)).toEqual([2]);
  });
});

describe('classTeacherClasses', () => {
  it('shows no class while the backend sends no role fields (fail closed)', () => {
    expect(classTeacherClasses([cls(1), cls(2)]).map((c) => c.id)).toEqual([]);
  });
  it('keeps only the classes flagged as class teacher', () => {
    const list = [cls(1, { is_class_teacher: true }), cls(2, { is_class_teacher: false }), cls(3)];
    expect(classTeacherClasses(list).map((c) => c.id)).toEqual([1]);
  });
  it('narrows to the class-teacher sections when they are listed', () => {
    const list = [
      cls(1, { is_class_teacher: true, class_teacher_section_ids: [11], assigned_section_ids: [10, 11] }),
      cls(2, { is_class_teacher: true, class_teacher_section_ids: [11], assigned_section_ids: [20] }),
      cls(3, { is_class_teacher: true, class_teacher_section_ids: [11], assigned_section_ids: null }),
      cls(11, { is_class_teacher: true, class_teacher_section_ids: [11] }),
    ];
    expect(classTeacherClasses(list).map((c) => c.id)).toEqual([1, 2, 3, 11]);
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
    const badges = roleBadgesFor(cls(1, { is_class_teacher: true, teaches: true, subjects: ['Maths', 'Science'] }), t);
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
  it('keeps the plain label and whole-class count for a class-wide grant', () => {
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
  it('builds one attendance target per class-teacher section only', () => {
    const two = cls(7, { name: 'Class 7', is_class_teacher: true, class_teacher_sections: [sec(71, 'A', 5), sec(72, 'B', 6)] });
    expect(attendanceTargets([two, classOne, cls(8, { name: 'Class 8', section: 'C' })])).toEqual([
      { classId: 7, sectionId: 71, label: 'Class 7 A' },
      { classId: 7, sectionId: 72, label: 'Class 7 B' },
      { classId: 1, sectionId: 11, label: 'Class 1 B' },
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
  it('lists only her sections of the class, with flags', () => {
    expect(sectionsOfClass(withSections).map((s) => s.id)).toEqual([15]);
    expect(sectionsOfClass(withSections)[0]).toMatchObject({ name: 'Section A', classTeacher: true });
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
  it('gives only her sections, even to the class teacher of one of them', () => {
    expect(cardSections(two).map((s) => s.id)).toEqual([15]);
  });
  it('falls back to one whole-class card when sections are unknown', () => {
    expect(cardSections(cls(3, { teaches: true, assigned_section_ids: null }))).toEqual([{ id: null, name: null }]);
    expect(cardSections(cls(4, { teaches: true, assigned_section_ids: [10] }))).toEqual([{ id: 10, name: null }]);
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


describe('assignedTargets (canonical scope)', () => {
  const meera = [
    cls(1, {
      name: 'Class 1', section: null, teaches: true, is_class_teacher: true,
      subject_list: [{ id: 5, name: 'English' }],
      assigned_section_ids: [11],
      class_teacher_sections: [sec(11, 'A', 4)],
      sections: [
        { id: 11, name: 'A', student_count: 4, class_teacher: true, teaches: true },
        { id: 12, name: 'B', student_count: 3, class_teacher: false, teaches: false },
      ],
    }),
    // Subject-only class with no role flags must not leak into any chooser.
    cls(9, { name: 'Class 9', section: 'B' }),
  ];
  it('expands only assigned class/section/subject', () => {
    expect(assignedTargets(meera).map((t) => t.label)).toEqual(['Class 1 A · English']);
    expect(teachingTargets(meera)).toHaveLength(1);
    expect(attendanceTargets(meera)).toEqual([{ classId: 1, sectionId: 11, label: 'Class 1 A' }]);
    expect(cardSections(meera[0]!).map((s) => s.id)).toEqual([11]);
  });
  it('summarises assignments for Today/Profile', () => {
    expect(assignedSummary(meera)).toEqual(['Class 1 A · Class teacher · English']);
  });
  it('groups My Classes by class+section, subjects inside (5 assignments -> 3 cards)', () => {
    const classes = [
      cls(1, {
        name: 'Class 1', section: null, teaches: true, is_class_teacher: true,
        subject_list: [{ id: 5, name: 'English' }, { id: 6, name: 'Mathematics' }],
        assigned_section_ids: [11, 12],
        class_teacher_sections: [sec(11, 'A', 4)],
        sections: [
          { id: 11, name: 'A', student_count: 4, class_teacher: true, teaches: true },
          { id: 12, name: 'B', student_count: 3, class_teacher: false, teaches: true },
        ],
      }),
      cls(9, {
        name: 'Class 9', section: null, teaches: true, is_class_teacher: true,
        subject_list: [{ id: 7, name: 'Social Science' }],
        assigned_section_ids: [92],
        class_teacher_sections: [sec(92, 'B', 6)],
        sections: [{ id: 92, name: 'B', student_count: 6, class_teacher: true, teaches: true }],
      }),
    ];
    const targets = assignedTargets(classes);
    expect(targets).toHaveLength(5);
    const groups = groupAssignedTargets(targets);
    expect(groups.map((g) => `${g.label} · ${g.subtitle}`)).toEqual([
      'Class 1 A · Class teacher · English, Mathematics',
      'Class 1 B · Subject teacher · English, Mathematics',
      'Class 9 B · Class teacher · Social Science',
    ]);
    // Subject-specific flows keep every target inside its group.
    expect(groups[0]?.targets.map((t) => t.subjectName)).toEqual(['English', 'Mathematics']);
  });
});


describe('classTeacherTargets + pickClassGroup (teacher-stable-8)', () => {
  // Live shape that hid Add Student: sections carry the class_teacher
  // flag, class_teacher_sections absent.
  const classes = [
    cls(1, {
      name: 'Class 1', section: null, teaches: true, is_class_teacher: true,
      subject_list: [{ id: 5, name: 'English' }, { id: 6, name: 'Mathematics' }],
      assigned_section_ids: [11, 12],
      sections: [
        { id: 11, name: 'A', student_count: 4, class_teacher: true, teaches: true },
        { id: 12, name: 'B', student_count: 3, class_teacher: false, teaches: true },
      ],
    }),
    cls(9, {
      name: 'Class 9', section: null, teaches: true, is_class_teacher: true,
      subject_list: [{ id: 7, name: 'Social Science' }],
      assigned_section_ids: [92],
      sections: [{ id: 92, name: 'B', student_count: 6, class_teacher: true, teaches: true }],
    }),
  ];

  it('finds class-teacher sections without class_teacher_sections', () => {
    expect(classTeacherTargets(classes)).toEqual([
      { classId: 1, className: 'Class 1', sectionId: 11, sectionName: 'A' },
      { classId: 9, className: 'Class 9', sectionId: 92, sectionName: 'B' },
    ]);
  });

  it('badge follows the tapped section role (teacher-stable-9)', () => {
    const t = (key: string, values?: Record<string, string | number>) => `${key}|${JSON.stringify(values ?? {})}`;
    const groups = groupAssignedTargets(assignedTargets(classes));
    const oneB = groups.find((g) => g.label === 'Class 1 B')!;
    const oneA = groups.find((g) => g.label === 'Class 1 A')!;
    const nineB = groups.find((g) => g.label === 'Class 9 B')!;
    expect(sectionRoleBadgeFor(oneB, t).label).toContain('subjectTeacherSection');
    expect(sectionRoleBadgeFor(oneB, t).label).toContain('"B"');
    expect(sectionRoleBadgeFor(oneB, t).label).not.toContain('classTeacher');
    expect(sectionRoleBadgeFor(oneA, t).label).toContain('classTeacherSection');
    expect(sectionRoleBadgeFor(oneA, t).label).toContain('"A"');
    expect(sectionRoleBadgeFor(nineB, t).label).toContain('classTeacherSection');
  });

  it('setup summary lists class-teacher sections only, not subject-only 1 B', () => {
    expect(classTeacherSummary(classes)).toBe('Class 1 A · Class 9 B');
  });

  it('class log preset is the first subject of the tapped section', () => {
    const targets = teachingTargets(classes);
    expect(presetTeachingTarget(targets, 1, 12)?.label).toBe('Class 1 B · English');
    expect(presetTeachingTarget(targets, 1, 11)?.label).toBe('Class 1 A · English');
    expect(presetTeachingTarget(targets, 9, 92)?.label).toBe('Class 9 B · Social Science');
    expect(presetTeachingTarget(targets, 1, 99)).toBeUndefined();
    expect(presetTeachingTarget(targets, null, null)).toBeUndefined();
  });

  it('opens the tapped section, never the class-teacher section', () => {
    const groups = groupAssignedTargets(assignedTargets(classes).filter((t) => t.classId === 1));
    expect(pickClassGroup(groups, 12)?.label).toBe('Class 1 B');
    expect(pickClassGroup(groups, 12)?.isClassTeacher).toBe(false);
    expect(pickClassGroup(groups, 11)?.label).toBe('Class 1 A');
    expect(pickClassGroup(groups, null)?.label).toBe('Class 1 A');
    // A section that is not hers fails closed instead of swapping to 1 A.
    expect(pickClassGroup(groups, 99)).toBeNull();
  });
});

import type { SchoolClass } from '@teacher/types/models';
import { noExamTargets, noExamVisibleInTab } from '../no-exam';

// Meera: Class 1 A English/Math class teacher, Class 1 B English/Math
// subject teacher, Class 9 B Social Science class teacher.
const meeraClasses: SchoolClass[] = [
  {
    id: 1, name: 'Class 1', section: null, code: null, level: null, students_count: null, status: null,
    teaches: true, is_class_teacher: true,
    subject_list: [{ id: 11, name: 'English' }, { id: 12, name: 'Mathematics' }],
    sections: [
      { id: 101, name: 'A', student_count: 30, teaches: true, class_teacher: true },
      { id: 102, name: 'B', student_count: 28, teaches: true, class_teacher: false },
    ],
  },
  {
    id: 9, name: 'Class 9', section: null, code: null, level: null, students_count: null, status: null,
    teaches: true, is_class_teacher: true,
    subject_list: [{ id: 91, name: 'Social Science' }],
    sections: [{ id: 902, name: 'B', student_count: 35, teaches: true, class_teacher: true }],
  },
];

const classOneCards = [101, 102].flatMap((sectionId) =>
  [11, 12].map((subjectId) => ({ classId: 1, sectionId, subjectId })),
);

describe('noExamTargets', () => {
  it('surfaces Class 9 B Social Science when only Class 1 has an exam', () => {
    const result = noExamTargets(meeraClasses, classOneCards);
    expect(result.map((t) => t.label)).toEqual(['Class 9 B · Social Science']);
  });

  it('is empty when every assigned subject has a card', () => {
    const covered = [...classOneCards, { classId: 9, sectionId: 902, subjectId: 91 }];
    expect(noExamTargets(meeraClasses, covered)).toEqual([]);
  });

  it('lists every assigned subject when no exam exists at all', () => {
    expect(noExamTargets(meeraClasses, []).map((t) => t.label)).toEqual([
      'Class 1 A · English',
      'Class 1 A · Mathematics',
      'Class 1 B · English',
      'Class 1 B · Mathematics',
      'Class 9 B · Social Science',
    ]);
  });

  it('a whole-class card covers its sections; another section does not', () => {
    const wholeClass = [11, 12].map((subjectId) => ({ classId: 1, sectionId: null, subjectId }));
    expect(noExamTargets(meeraClasses, wholeClass).map((t) => t.label)).toEqual(['Class 9 B · Social Science']);
    const onlyA = [11, 12].map((subjectId) => ({ classId: 1, sectionId: 101, subjectId }));
    expect(noExamTargets(meeraClasses, onlyA).map((t) => t.label)).toContain('Class 1 B · English');
  });

  it('suppresses the claim when the sheet could not be read', () => {
    const result = noExamTargets(meeraClasses, classOneCards, [{ classId: 9, sectionId: 902 }]);
    expect(result).toEqual([]);
  });

  it('never invents targets for unassigned classes', () => {
    expect(noExamTargets([], [])).toEqual([]);
  });
});

describe('noExamVisibleInTab', () => {
  it('shows in Pending and All, never Submitted', () => {
    expect(noExamVisibleInTab('pending')).toBe(true);
    expect(noExamVisibleInTab('all')).toBe(true);
    expect(noExamVisibleInTab('submitted')).toBe(false);
  });
});

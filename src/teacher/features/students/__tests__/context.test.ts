import { assignedTargets } from '@teacher/features/classes/roles';
import type { SchoolClass } from '@teacher/types/models';
import { studentsContextLabel } from '../context';

// Meera: Class 1 A class teacher, Class 1 B subject teacher, Class 9 B class teacher.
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
const targets = assignedTargets(meeraClasses);

describe('studentsContextLabel', () => {
  it('labels the exact assigned section', () => {
    expect(studentsContextLabel(targets, 1, 101)).toBe('Class 1 A');
    expect(studentsContextLabel(targets, 1, 102)).toBe('Class 1 B');
    expect(studentsContextLabel(targets, 9, 902)).toBe('Class 9 B');
  });

  it('labels a single-section class without a section param', () => {
    expect(studentsContextLabel(targets, 9, null)).toBe('Class 9 B');
    expect(studentsContextLabel(targets, 1, null)).toBe('Class 1');
  });

  it('fails closed for unassigned class or section', () => {
    expect(studentsContextLabel(targets, 5, 501)).toBeNull();
    expect(studentsContextLabel(targets, 1, 999)).toBeNull();
    expect(studentsContextLabel(targets, 9, 901)).toBeNull();
    expect(studentsContextLabel(targets, null, null)).toBeNull();
    expect(studentsContextLabel([], 1, 101)).toBeNull();
  });
});

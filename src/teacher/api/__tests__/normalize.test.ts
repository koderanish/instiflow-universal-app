import { normalizeClass, normalizeExam } from '../normalize';
import type { SchoolClass } from '@teacher/types/models';

const base = { name: 'Class 2', section: null, code: null, level: null, status: null } as const;

describe('normalizeClass', () => {
  it('turns string bigint ids into numbers so route params match', () => {
    const raw = {
      ...base,
      id: '2',
      students_count: '120',
      assigned_section_ids: ['11', '12'],
      class_teacher_section_ids: ['11'],
      subject_list: [{ id: '7', name: 'Science' }],
      class_teacher_sections: [{ id: '11', name: 'B', student_count: '30' }],
    } as unknown as SchoolClass;
    const c = normalizeClass(raw);
    expect(c.id).toBe(2);
    expect([2].includes(c.id)).toBe(true);
    expect(c.students_count).toBe(120);
    expect(c.assigned_section_ids).toEqual([11, 12]);
    expect(c.class_teacher_section_ids).toEqual([11]);
    expect(c.subject_list).toEqual([{ id: 7, name: 'Science' }]);
    expect(c.class_teacher_sections?.[0]).toMatchObject({ id: 11, student_count: 30 });
  });

  it('keeps null and missing optional fields as they are', () => {
    const c = normalizeClass({ ...base, id: 3, students_count: null, assigned_section_ids: null } as SchoolClass);
    expect(c.assigned_section_ids).toBeNull();
    expect(c.students_count).toBeNull();
    expect(c.subject_list).toBeUndefined();
  });
});

describe('normalizeExam', () => {
  it('turns the exam id into a number', () => {
    const e = normalizeExam({ id: '5', name: 'Class 1 Test', start_date: null, end_date: null, status: null } as never);
    expect(e.id).toBe(5);
  });
});

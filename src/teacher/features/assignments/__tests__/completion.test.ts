import type { Assignment, SubmissionRow } from '@teacher/types/models';

import { completionPercent, formatSubmittedDay, isDone, partition, recentForClass } from '../completion';

const row = (over: Partial<SubmissionRow> = {}): SubmissionRow => ({
  student_id: 1,
  full_name: 'Rahul Kumar',
  admission_no: null,
  status: 'pending',
  submitted_at: null,
  marks: null,
  feedback: null,
  graded_at: null,
  ...over,
});

describe('completion', () => {
  it('counts submitted, late and graded as done, pending as not complete', () => {
    expect(isDone('submitted')).toBe(true);
    expect(isDone('late')).toBe(true);
    expect(isDone('graded')).toBe(true);
    expect(isDone('pending')).toBe(false);
    expect(isDone('not_completed')).toBe(false);
  });

  it('partitions rows preserving order', () => {
    const rows = [row({ student_id: 1 }), row({ student_id: 2, status: 'submitted' }), row({ student_id: 3, status: 'graded' }), row({ student_id: 4, status: 'not_completed' })];
    const { done, pending } = partition(rows);
    expect(done.map((r) => r.student_id)).toEqual([2, 3]);
    expect(pending.map((r) => r.student_id)).toEqual([1, 4]);
  });

  it('computes safe percentages', () => {
    expect(completionPercent(8, 12)).toBe(67);
    expect(completionPercent(0, 0)).toBe(0);
    expect(completionPercent(12, 12)).toBe(100);
  });

  it('formats the submitted day without a year', () => {
    expect(formatSubmittedDay('2026-10-12T10:00:00.000Z', 'en')).toMatch(/12.*Oct|Oct.*12/);
    expect(formatSubmittedDay(null, 'en')).toBeNull();
    expect(formatSubmittedDay('not-a-date', 'en')).toBeNull();
  });
});

describe('recentForClass', () => {
  const hw = (over: Partial<Assignment> = {}): Assignment => ({
    id: 1,
    title: 'Worksheet',
    description: null,
    class_id: 22,
    class_name: 'Class 2',
    subject_id: 45,
    subject_name: 'History',
    teacher_id: 14,
    due_date: null,
    max_marks: null,
    status: 'active',
    total_students: 30,
    submitted_count: 0,
    graded_count: 0,
    created_at: '2026-10-01T05:00:00.000Z',
    updated_at: '2026-10-01T05:00:00.000Z',
    ...over,
  });

  it('returns one class newest-first, capped, excluding the edited one', () => {
    const all = [
      hw({ id: 1, created_at: '2026-10-01T05:00:00.000Z' }),
      hw({ id: 2, class_id: 19, created_at: '2026-10-05T05:00:00.000Z' }),
      hw({ id: 3, status: 'closed', created_at: '2026-10-03T05:00:00.000Z' }),
      hw({ id: 4, status: 'draft', created_at: '2026-10-04T05:00:00.000Z' }),
    ];
    expect(recentForClass(all, 22).map((a) => a.id)).toEqual([4, 3, 1]);
    expect(recentForClass(all, 22, 3).map((a) => a.id)).toEqual([4, 1]);
    expect(recentForClass(all, 22, undefined, 2).map((a) => a.id)).toEqual([4, 3]);
    expect(recentForClass(all, null)).toEqual([]);
  });
});

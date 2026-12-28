import type { CurriculumUnit } from '@teacher/api/services/syllabus.service';
import type { TimetablePeriod, TimetableSlot } from '@teacher/api/services/timetable.service';
import type { SchoolClass } from '@teacher/types/models';
import { defaultUnitId, istWeekdayName, teachingPairs, tickedTopics, todaysTargets, unitProgress } from '../model';

const period = (id: string, startTime: string, endTime: string, isBreak = false): TimetablePeriod => ({ id, name: `P${id}`, startTime, endTime, isBreak });
const slot = (id: number, periodId: string, subject: string | null, extra: Partial<TimetableSlot> = {}): TimetableSlot => ({
  id, academicYear: null, classLevel: 'Class 5', section: 'A', day: 'Monday', periodId, subject, teacher: null, teacherId: null, room: null, status: null, ...extra,
});
const cls = (id: number, extra: Partial<SchoolClass> = {}): SchoolClass => ({
  id, name: 'Class 5', section: 'A', code: null, level: null, students_count: null, status: null, ...extra,
});

// 2026-10-05 is a Monday. 20:00 UTC on Sunday is already Monday 01:30 in IST.
const mondayIST = new Date('2026-10-04T20:00:00Z');
const periods = [period('2', '10:00:00', '10:45:00'), period('1', '09:00:00', '09:45:00'), period('b', '09:45:00', '10:00:00', true)];

describe('istWeekdayName', () => {
  it('uses the IST day, not the phone day', () => {
    expect(istWeekdayName(mondayIST)).toBe('Monday');
    expect(istWeekdayName(new Date('2026-10-04T10:00:00Z'))).toBe('Sunday');
  });
});

describe('todaysTargets', () => {
  it("lists only today's periods in time order with class, subject and times", () => {
    const slots = [slot(1, '2', 'Science', { classLevel: 'Class 6', section: 'B' }), slot(2, '1', 'Maths'), slot(3, '1', 'Maths', { day: 'Tuesday' }), slot(4, 'b', 'Tea')];
    const targets = todaysTargets(slots, periods, [], mondayIST);
    expect(targets.map((t) => [t.time, t.label, t.subject])).toEqual([
      ['9:00 AM - 9:45 AM', 'Class 5 A', 'Maths'],
      ['10:00 AM - 10:45 AM', 'Class 6 B', 'Science'],
    ]);
  });

  it('takes the subject id from the slot, else from the class subject list, else null', () => {
    const slots = [slot(1, '1', 'Maths', { subject_id: 7 }), slot(2, '2', 'Science')];
    const classes = [cls(1, { teaches: true, assigned_section_ids: null, subject_list: [{ id: 7, name: 'Maths' }, { id: 8, name: 'science' }] })];
    expect(todaysTargets(slots, periods, classes, mondayIST).map((t) => t.subjectId)).toEqual([7, 8]);
    expect(todaysTargets([slot(1, '1', 'Maths')], periods, [], mondayIST)[0]?.subjectId).toBeNull();
  });

  it('is empty on a day without periods and skips slots without a subject', () => {
    expect(todaysTargets([slot(1, '1', 'Maths', { day: 'Friday' })], periods, [], mondayIST)).toEqual([]);
    expect(todaysTargets([slot(1, '1', null)], periods, [], mondayIST)).toEqual([]);
  });
});

describe('teachingPairs', () => {
  it('lists each class and subject the teacher takes, with ids when known', () => {
    const classes = [
      cls(1, { teaches: true, sections: [{ id: 11, name: 'A', student_count: 4, class_teacher: false, teaches: true }], subject_list: [{ id: 3, name: 'Maths' }, { id: 4, name: 'Science' }] }),
      cls(2, { teaches: true, section: 'B', sections: [{ id: 12, name: 'B', student_count: 3, class_teacher: false, teaches: true }], subjects: ['English'] }),
      cls(3, { teaches: false, subjects: ['Hindi'] }),
      cls(4),
    ];
    expect(teachingPairs(classes).map((p) => [p.label, p.subject, p.subjectId])).toEqual([
      ['Class 5 A', 'Maths', 3],
      ['Class 5 A', 'Science', 4],
      ['Class 5 B', 'English', null],
    ]);
  });
});

const unit = (id: string, statuses: string[]): CurriculumUnit => ({ id, title: `Unit ${id}`, topics: statuses.map((status, i) => ({ id: `${id}.${i}`, title: `T${id}.${i}`, status })) });

describe('curriculum helpers', () => {
  it('opens the first unit that still has topics to do', () => {
    expect(defaultUnitId([unit('1', ['completed', 'completed']), unit('2', ['completed', 'not_started']), unit('3', ['not_started'])])).toBe('2');
  });
  it('falls back to the first unit when everything is done, and to null when there are no units', () => {
    expect(defaultUnitId([unit('1', ['completed']), unit('2', ['completed'])])).toBe('1');
    expect(defaultUnitId([unit('1', [])])).toBe('1');
    expect(defaultUnitId([])).toBeNull();
  });
  it('computes progress including ticked topics, and lists only newly ticked ones', () => {
    const units = [unit('1', ['completed', 'not_started', 'not_started', 'not_started'])];
    const ticked = new Set(['1.1', '1.0']);
    expect(unitProgress(units[0] ?? null, ticked)).toBe(50);
    expect(unitProgress(null, ticked)).toBe(0);
    expect(tickedTopics(units, ticked).map((t) => t.id)).toEqual(['1.1']);
  });
});

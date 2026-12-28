import type { TimetablePeriod, TimetableSlot } from '@teacher/api/services/timetable.service';
import type { SchoolClass } from '@teacher/types/models';
import { assignedTargets } from '@teacher/features/classes/roles';
import { buildDayPeriods, canonicalDaySlots, classLabel, displayTime, findClassForSlot, parseMinutes, periodState, pickUpNext, roomLabel, startedClasses, weekdayKey } from '../plan';

const at = (h: number, m = 0) => new Date(2026, 9, 5, h, m); // Monday

const period = (id: string, startTime: string, endTime: string, isBreak = false): TimetablePeriod => ({ id, name: `P${id}`, startTime, endTime, isBreak });
const slot = (id: number, periodId: string, classLevel: string, section: string | null, day = 'Monday'): TimetableSlot => ({
  id, academicYear: null, classLevel, section, day, periodId, subject: 'Maths', teacher: null, teacherId: null, room: '12', status: null,
});

const periods = [period('1', '09:00:00', '09:45:00'), period('b', '09:45:00', '10:00:00', true), period('2', '10:00:00', '10:45:00'), period('3', '11:00:00', '11:45:00')];
const slots = [slot(1, '1', 'Class 5', 'A'), slot(2, '2', 'Class 6', 'B'), slot(3, '3', 'Class 5', 'A'), slot(4, '1', 'Class 7', 'C', 'Tuesday'), slot(5, 'b', 'X', null)];

describe('parseMinutes', () => {
  it('reads 24 hour and 12 hour times', () => {
    expect(parseMinutes('09:30')).toBe(570);
    expect(parseMinutes('09:30:00')).toBe(570);
    expect(parseMinutes('9:30 AM')).toBe(570);
    expect(parseMinutes('12:00 AM')).toBe(0);
    expect(parseMinutes('12:15 pm')).toBe(735);
    expect(parseMinutes('2:05 PM')).toBe(845);
    // Backend rows can carry a 24h hour with a stray meridiem.
    expect(parseMinutes('13:00 PM')).toBe(780);
    expect(parseMinutes('13:45 PM')).toBe(825);
  });
  it('rejects what it cannot read', () => {
    for (const bad of [null, undefined, '', 'noon', '25:00', '10:75', '24:00 PM']) expect(parseMinutes(bad)).toBeNull();
  });
});

describe('displayTime and weekdayKey', () => {
  it('formats one 12h style everywhere', () => {
    expect(displayTime('08:00')).toBe('8:00 AM');
    expect(displayTime('09:30:00')).toBe('9:30 AM');
    expect(displayTime('9:30 AM')).toBe('9:30 AM');
    expect(displayTime('12:00')).toBe('12:00 PM');
    expect(displayTime('13:00 PM')).toBe('1:00 PM');
    expect(displayTime('13:45')).toBe('1:45 PM');
    expect(displayTime('00:05')).toBe('12:05 AM');
    expect(displayTime('soon')).toBe('soon');
  });
  it('strips a leading Room from room names', () => {
    expect(roomLabel('Room 103')).toBe('103');
    expect(roomLabel('room 103')).toBe('103');
    expect(roomLabel('103')).toBe('103');
    expect(roomLabel('Classroom 5')).toBe('Classroom 5');
    expect(roomLabel(null)).toBeNull();
    expect(roomLabel('   ')).toBeNull();
  });
  it('names the weekday in English', () => {
    expect(weekdayKey(at(8))).toBe('Monday');
    expect(weekdayKey(new Date(2026, 9, 4))).toBe('Sunday');
  });
});

describe('buildDayPeriods', () => {
  it('keeps only that day\'s teaching periods in time order', () => {
    const day = buildDayPeriods(slots, [...periods].reverse(), 'Monday');
    expect(day.map((p) => p.id)).toEqual(['1', '2', '3']);
    expect(day[0]?.start).toBe(540);
  });
  it('is empty when nothing is taught', () => {
    expect(buildDayPeriods(slots, periods, 'Sunday')).toEqual([]);
    expect(buildDayPeriods([], periods, 'Monday')).toEqual([]);
  });
  it('never drops a canonical slot for unreadable period times', () => {
    const day = buildDayPeriods(slots, [period('1', 'soon', '09:45')], 'Monday');
    expect(day.map((p) => p.id)).toEqual(['1']);
    expect(day[0]?.end).toBeGreaterThan(day[0]?.start ?? 0);
  });
});

describe('pickUpNext', () => {
  const day = buildDayPeriods(slots, periods, 'Monday');
  it('returns the running period', () => {
    const next = pickUpNext(day, at(10, 20));
    expect(next?.state).toBe('current');
    expect(next?.period.id).toBe('2');
    expect(next?.startsInMinutes).toBe(0);
  });
  it('returns the next one, with minutes to go, before school and between periods', () => {
    expect(pickUpNext(day, at(8, 30))).toMatchObject({ state: 'next', startsInMinutes: 30 });
    expect(pickUpNext(day, at(10, 50))).toMatchObject({ state: 'next', startsInMinutes: 10, period: { id: '3' } });
  });
  it('treats the end minute as finished and the start minute as started', () => {
    expect(pickUpNext(day, at(9, 45))?.period.id).toBe('2');
    expect(pickUpNext(day, at(9, 0))?.state).toBe('current');
  });
  it('is null after the last period or on an empty day', () => {
    expect(pickUpNext(day, at(11, 45))).toBeNull();
    expect(pickUpNext([], at(9))).toBeNull();
  });
});

describe('periodState and startedClasses', () => {
  const day = buildDayPeriods(slots, periods, 'Monday');
  it('labels each period', () => {
    expect(day.map((p) => periodState(p, at(10, 30)))).toEqual(['done', 'current', 'upcoming']);
  });
  it('lists each started class once', () => {
    expect(startedClasses(day, at(12)).map((p) => classLabel(p.slot))).toEqual(['Class 5 A', 'Class 6 B']);
    expect(startedClasses(day, at(8))).toEqual([]);
  });
});

describe('findClassForSlot', () => {
  const classes: SchoolClass[] = [
    { id: 1, name: 'Class 5', section: 'A', code: null, level: null, students_count: 30, status: null },
    { id: 2, name: 'Class 5', section: 'B', code: null, level: null, students_count: 28, status: null },
    { id: 3, name: 'Class 6', section: null, code: null, level: null, students_count: 20, status: null },
  ];
  it('matches name and section, ignoring case and spaces', () => {
    expect(findClassForSlot({ classLevel: ' class 5 ', section: 'b' }, classes)?.id).toBe(2);
  });
  it('falls back to the first class of that name only when the slot has no section', () => {
    expect(findClassForSlot({ classLevel: 'Class 6', section: null }, classes)?.id).toBe(3);
    expect(findClassForSlot({ classLevel: 'Class 5', section: null }, classes)?.id).toBe(1);
    expect(findClassForSlot({ classLevel: 'Class 5', section: 'Z' }, classes)).toBeNull();
    expect(findClassForSlot({ classLevel: null, section: 'A' }, classes)).toBeNull();
  });
  it('prefers the class id (either spelling) over the names', () => {
    expect(findClassForSlot({ classLevel: 'Class 5', section: 'A', classId: 2 }, classes)?.id).toBe(2);
    expect(findClassForSlot({ classLevel: 'Class 5', section: 'A', class_id: 3 }, classes)?.id).toBe(3);
  });
  it('falls back to the names when the id is missing or unknown', () => {
    expect(findClassForSlot({ classLevel: 'Class 5', section: 'B', classId: null }, classes)?.id).toBe(2);
    expect(findClassForSlot({ classLevel: 'Class 5', section: 'B', classId: 99 }, classes)?.id).toBe(2);
  });
});

describe('canonical slots (Today = Diary = Timetable)', () => {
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
  const targets = assignedTargets(meeraClasses);
  const dayPeriods = [period('1', '08:00', '08:45'), period('6', '13:00 PM', '13:45 PM')];
  const mondaySlots: TimetableSlot[] = [
    { ...slot(1, '1', 'Class 1', 'A'), subject: 'English' },
    { ...slot(2, '1', 'Class 1', 'A'), subject: 'Mathematics' },
    { ...slot(3, '6', 'Class 9', 'B'), subject: 'Social Science' },
  ];

  it('lists every assigned period today, including the 1 PM Class 9 B period', () => {
    const day = buildDayPeriods(mondaySlots, dayPeriods, 'Monday', targets);
    expect(day.map((p) => `${p.id}:${p.slot.subject}:${classLabel(p.slot)}`)).toEqual([
      '1:Mathematics:Class 1 A',
      '6:Social Science:Class 9 B',
    ]);
    expect(day).toHaveLength(2); // the Today count: 2 periods
    expect(displayTime(day[1]?.startTime ?? '')).toBe('1:00 PM');
  });

  it('picks the same duplicate winner regardless of row order (Timetable parity)', () => {
    const reversed = [...mondaySlots].reverse();
    expect(canonicalDaySlots(mondaySlots, 'Monday', targets).get('1')?.subject).toBe('Mathematics');
    expect(canonicalDaySlots(reversed, 'Monday', targets).get('1')?.subject).toBe('Mathematics');
    expect(buildDayPeriods(reversed, dayPeriods, 'Monday', targets).map((p) => p.slot.subject)).toEqual([
      'Mathematics',
      'Social Science',
    ]);
  });

  it('applies scope before dedupe so an out-of-scope duplicate cannot hide her slot', () => {
    const withStale: TimetableSlot[] = [
      { ...slot(99, '6', 'Class 9', 'A'), subject: 'Social Science' },
      ...mondaySlots,
    ];
    const day = buildDayPeriods(withStale, dayPeriods, 'Monday', targets);
    expect(day.map((p) => classLabel(p.slot))).toEqual(['Class 1 A', 'Class 9 B']);
  });

  it('fails closed with known-empty targets and prefers active/newest-year rows', () => {
    expect(buildDayPeriods(mondaySlots, dayPeriods, 'Monday', [])).toEqual([]);
    const rows: TimetableSlot[] = [
      { ...slot(5, '1', 'Class 1', 'A'), subject: 'English', academicYear: '2025-26' },
      { ...slot(4, '1', 'Class 1', 'A'), subject: 'Mathematics', academicYear: '2026-27' },
      { ...slot(6, '1', 'Class 1', 'A'), subject: 'English', academicYear: '2026-27', status: 'inactive' },
    ];
    expect(canonicalDaySlots(rows, 'Monday', targets).get('1')?.subject).toBe('Mathematics');
  });

  it('keeps both periods when slot ids point at duplicate rows but names match', () => {
    // Live shape: slot subject/section ids differ from the classes payload
    // ids (duplicate rows), names identical. Strict id-only scope deleted
    // Mathematics and Class 9 B, leaving English only.
    const dupSlots: TimetableSlot[] = [
      { ...slot(4101, '1', 'Class 1', 'A'), subject: 'English', classId: 101, sectionId: 1001, subjectId: 5001, room: '101' },
      { ...slot(4102, '1', 'Class 1', 'A'), subject: 'Mathematics', classId: 101, sectionId: 1001, subjectId: 5002, room: '101' },
      { ...slot(4103, '6', 'Class 9', 'Section B'), subject: 'Social Science', classId: 109, sectionId: 1902, subjectId: 5901 },
    ];
    const day = buildDayPeriods(dupSlots, dayPeriods, 'Monday', targets);
    expect(day.map((p) => `${p.slot.subject}:${classLabel(p.slot)}`)).toEqual([
      'Mathematics:Class 1 A',
      'Social Science:Class 9 Section B',
    ]);
    expect(day).toHaveLength(2);
  });

  it('keeps both periods with subject aliases and missing/zero ids', () => {
    const aliasSlots: TimetableSlot[] = [
      { ...slot(1, '1', '1', 'A'), subject: 'English', classId: 0, sectionId: 0, subjectId: 0 },
      { ...slot(2, '1', '1', 'A'), subject: 'Math', classId: 0, sectionId: 0, subjectId: 0 },
      { ...slot(3, '6', '9', 'B'), subject: 'SST', classId: 0, sectionId: 0, subjectId: 0 },
    ];
    const day = buildDayPeriods(aliasSlots, dayPeriods, 'Monday', targets);
    expect(day.map((p) => p.slot.subject)).toEqual(['Math', 'SST']);
  });

  it('still fails closed for a different section or subject name', () => {
    const foreign: TimetableSlot[] = [
      { ...slot(1, '1', 'Class 1', 'A'), subject: 'English' },
      { ...slot(2, '6', 'Class 9', 'A'), subject: 'Social Science' },
      { ...slot(3, '6', 'Class 9', 'B'), subject: 'Hindi' },
    ];
    // Neither the other section nor another teacher's subject in her
    // section widens her scope.
    const day = buildDayPeriods(foreign, dayPeriods, 'Monday', targets);
    expect(day.map((p) => `${p.slot.subject}:${classLabel(p.slot)}`)).toEqual(['English:Class 1 A']);
  });

  it('keeps Period 6 when its period end time is legacy/inverted', () => {
    const legacy = [period('1', '08:00 AM', '08:40 AM'), period('6', '13:00 PM', '01:40 AM')];
    const withSlotTimes = mondaySlots.map((s) =>
      s.periodId === '6' ? { ...s, startTime: '13:00 PM', endTime: '13:40 PM' } : s,
    );
    const day = buildDayPeriods(withSlotTimes, legacy, 'Monday', targets);
    expect(day).toHaveLength(2);
    expect(displayTime(day[1]?.startTime ?? '')).toBe('1:00 PM');
    expect(day[1]?.end).toBe(13 * 60 + 40);
    // Even without slot times the class stays visible with a nominal span.
    const bare = buildDayPeriods(mondaySlots, legacy, 'Monday', targets);
    expect(bare).toHaveLength(2);
    expect(bare[1]?.end).toBeGreaterThan(bare[1]?.start ?? 0);
  });

  it('keeps the 9 B target when the section teaches flag is missing but the grant names it', () => {
    const flagless: SchoolClass[] = [
      meeraClasses[0] as SchoolClass,
      {
        id: 9, name: 'Class 9', section: null, code: null, level: null, students_count: null, status: null,
        teaches: true, is_class_teacher: true,
        subject_list: [{ id: 91, name: 'Social Science' }],
        assigned_section_ids: [902],
        sections: [{ id: 902, name: 'B', student_count: 35, teaches: false, class_teacher: true }],
      },
    ];
    const day = buildDayPeriods(mondaySlots, dayPeriods, 'Monday', assignedTargets(flagless));
    expect(day).toHaveLength(2);
    expect(assignedTargets(flagless).map((t) => t.label)).toContain('Class 9 B · Social Science');
  });
});

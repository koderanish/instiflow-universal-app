import type { TimetablePeriod, TimetableSlot } from '@teacher/api/services/timetable.service';
import type { SchoolClass } from '@teacher/types/models';
import { buildDayPeriods, classLabel, displayTime, findClassForSlot, parseMinutes, periodState, pickUpNext, roomLabel, startedClasses, weekdayKey } from '../plan';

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
  });
  it('rejects what it cannot read', () => {
    for (const bad of [null, undefined, '', 'noon', '25:00', '10:75', '13:00 PM']) expect(parseMinutes(bad)).toBeNull();
  });
});

describe('displayTime and weekdayKey', () => {
  it('drops seconds only', () => {
    expect(displayTime('09:30:00')).toBe('09:30');
    expect(displayTime('9:30 AM')).toBe('9:30 AM');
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
  it('skips periods with unreadable times', () => {
    expect(buildDayPeriods(slots, [period('1', 'soon', '09:45')], 'Monday')).toEqual([]);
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

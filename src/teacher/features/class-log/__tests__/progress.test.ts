import { allTargetProgress, setupChecklist, targetProgress, unitsForTarget } from '../progress';
import type { AssignedTarget } from '@teacher/features/classes/roles';
import type { ClassLogEntry, SyllabusUnit } from '@teacher/types/models';

const target = (over: Partial<AssignedTarget> = {}): AssignedTarget => ({
  classId: 1,
  className: 'Class 1',
  sectionId: 11,
  sectionName: 'A',
  subjectId: 101,
  subjectName: 'English',
  isClassTeacher: true,
  teaches: true,
  label: 'Class 1 A · English',
  key: '1:11:101',
  ...over,
});

const unit = (over: Partial<SyllabusUnit> = {}): SyllabusUnit => ({
  id: 'u1:Class 1',
  number: '1',
  title: 'Unit 1',
  chaptersCount: 2,
  progressPercent: null,
  status: null,
  targetDate: null,
  subjectName: 'English',
  className: 'Class 1',
  section: null,
  academicYear: null,
  chapters: [
    { id: 't1', number: '1', title: 'Letters', targetDate: null, status: 'not_started', material: null },
    { id: 't2', number: '2', title: 'Words', targetDate: null, status: 'not_started', material: null },
  ],
  ...over,
});

const log = (over: Partial<ClassLogEntry> = {}): ClassLogEntry => ({
  id: '1',
  date: '2026-12-28',
  displayDate: '28 Dec 2026',
  dayLabel: 'Today',
  time: '',
  className: 'Class 1',
  section: 'A',
  subject: 'English',
  timetableSlotId: null,
  homework: '',
  unitTitle: 'Unit 1',
  chapterTitle: 'Letters',
  topic: 'Letters',
  completedTopics: ['Letters'],
  topicProgress: 100,
  notes: '',
  createdAt: '2026-12-28T08:00:00.000Z',
  ...over,
});

describe('syllabus progress per assigned target', () => {
  it('counts completed topics once, however often the same topic is logged', () => {
    const p = targetProgress(target(), [unit()], [log(), log({ id: '2', date: '2026-12-27' })]);
    expect(p).toMatchObject({ total: 2, completed: 1, percentage: 50, currentUnit: 'Unit 1', lastTopic: 'Letters', nextTopic: 'Words' });
  });

  it('a log for another section does not tick this section', () => {
    const p = targetProgress(target(), [unit()], [log({ section: 'B' })]);
    expect(p.completed).toBe(0);
    expect(p.percentage).toBe(0);
    expect(p.nextTopic).toBe('Letters');
  });

  it('no syllabus means no percent, never a fake number', () => {
    const p = targetProgress(target({ subjectName: 'Mathematics', label: 'Class 1 A · Mathematics' }), [unit()], []);
    expect(p.total).toBe(0);
    expect(p.percentage).toBeNull();
    expect(p.currentUnit).toBeNull();
  });

  it('every teaching target appears, class-teacher-only targets do not', () => {
    const list = allTargetProgress(
      [
        target(),
        target({ sectionId: 12, sectionName: 'B', label: 'Class 1 B · English', key: '1:12:101', isClassTeacher: false }),
        target({ subjectId: null, subjectName: null, teaches: false, label: 'Class 9 B', key: '9:91:0' }),
      ],
      [unit()],
      [log()]
    );
    expect(list.map((p) => p.label)).toEqual(['Class 1 A · English', 'Class 1 B · English']);
    expect(list[0]?.percentage).toBe(50);
    expect(list[1]?.percentage).toBe(0);
  });

  it('setup checklist percent covers syllabus and students', () => {
    const progress = allTargetProgress([target()], [unit()], []);
    const setup = setupChecklist(progress, [
      { label: 'Class 1 A', studentCount: 4 },
      { label: 'Class 9 B', studentCount: 0 },
    ]);
    expect(setup.items.map((i) => i.done)).toEqual([true, true, false]);
    expect(setup.percentage).toBe(67);
  });

  it('units match by class, section and subject names', () => {
    expect(unitsForTarget([unit(), unit({ id: 'u2', subjectName: 'Hindi' })], target())).toHaveLength(1);
    expect(unitsForTarget([unit({ section: 'B' })], target())).toHaveLength(0);
  });
});

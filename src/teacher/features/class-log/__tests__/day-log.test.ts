import { datesWithLogs, dayRows, daySummary, effectiveProgress, groupLogsBySubject, logForSlot, logMatchesSlot, monthGrid, monthRange, progressPercent, slotStatus, syllabusChapterKey, syllabusLines, syllabusProgress, taughtChapters, toISODate, unitsForRow } from '../day-log';
import type { ClassLogEntry, SyllabusUnit } from '@teacher/types/models';

const log = (over: Partial<ClassLogEntry> = {}): ClassLogEntry => ({
  id: '1',
  date: '2026-10-04',
  displayDate: '04 Oct 2026',
  dayLabel: 'Today',
  time: '10:00 AM',
  className: 'Class 2',
  section: 'Section A',
  subject: 'History',
  timetableSlotId: 7,
  homework: '',
  unitTitle: '',
  chapterTitle: '',
  topic: 'Harappa',
  completedTopics: [],
  topicProgress: 0,
  notes: '',
  createdAt: '2026-10-04T10:00:00.000Z',
  ...over,
});

const slot = (over: object = {}) => ({ classLevel: 'Class 2', section: 'Section A', subject: 'History', ...over });

describe('log matching', () => {
  it('ignores spacing and case', () => {
    expect(logMatchesSlot({ className: 'class  2', section: 'section a', subject: 'HISTORY' }, slot())).toBe(true);
    expect(logMatchesSlot({ className: 'Class 2', section: 'Section A', subject: 'Science' }, slot())).toBe(false);
    expect(logMatchesSlot({ className: 'Class 2', section: 'Section B', subject: 'History' }, slot())).toBe(false);
  });
  it('finds the log for a slot and date only', () => {
    const logs = [log(), log({ id: '2', date: '2026-10-03' })];
    expect(logForSlot(logs, slot(), '2026-10-04')?.id).toBe('1');
    expect(logForSlot(logs, slot(), '2026-10-05')).toBeNull();
  });
});

describe('statuses', () => {
  it('completed wins, started means pending, future means upcoming', () => {
    expect(slotStatus(600, 645, 620, true)).toBe('completed');
    expect(slotStatus(600, 645, 620, false)).toBe('pending');
    expect(slotStatus(600, 645, 599, false)).toBe('upcoming');
    expect(slotStatus(600, 645, 700, false)).toBe('pending');
  });
  it('summarises the day', () => {
    expect(daySummary(['completed', 'completed', 'pending', 'upcoming', 'pending'])).toEqual({ total: 5, completed: 2, pending: 2, upcoming: 1 });
  });
});

describe('rows and week strip', () => {
  const period = (id: string, start: number, end: number, s: object = {}) => ({
    id,
    name: 'P1',
    startTime: '10:00',
    endTime: '10:45',
    start,
    end,
    slot: { id: 7, classLevel: 'Class 2', section: 'Section A', subject: 'History', ...s } as any,
  });
  it('builds rows only for periods with a class', () => {
    const free = period('b', 660, 705);
    (free.slot as any).classLevel = null;
    const rows = dayRows([period('a', 600, 645), free], [log()], '2026-10-04', 620);
    expect(rows.map((r) => [r.subject, r.status])).toEqual([['History', 'completed']]);
    expect(rows[0]?.slotId).toBe(7);
  });
  it('builds a Monday-first month grid with log dots support', () => {
    // October 2026: 1 Oct is a Thursday -> 3 leading blanks.
    const rows = monthGrid(2026, 10, '2026-10-04');
    expect(rows[0]?.slice(0, 4).map((c) => c?.dateNum ?? null)).toEqual([null, null, null, 1]);
    expect(rows.flat().filter(Boolean)).toHaveLength(31);
    expect(rows.flat().find((c) => c?.iso === '2026-10-04')?.isToday).toBe(true);
    expect(monthRange(2026, 2)).toEqual({ from: '2026-02-01', to: '2026-02-28' });
    expect(monthRange(2024, 2)).toEqual({ from: '2024-02-01', to: '2024-02-29' });
    expect(datesWithLogs([log(), log({ id: '2', date: '2026-10-03' }), log({ id: '3', date: '2026-10-03' })])).toEqual(
      new Set(['2026-10-04', '2026-10-03'])
    );
    expect(toISODate(new Date(2026, 9, 4))).toBe('2026-10-04');
  });
});

describe('progress and syllabus matching', () => {
  const unit = (over: Partial<SyllabusUnit> = {}): SyllabusUnit => ({
    id: 'u1',
    number: '1',
    title: 'Algebra',
    chaptersCount: 2,
    progressPercent: 50,
    status: 'In Progress',
    targetDate: null,
    subjectName: 'Mathematics',
    className: 'Class 10',
    section: 'A',
    academicYear: null,
    chapters: [
      { id: 'c1', number: '1', title: 'Linear Equations', targetDate: null, status: 'completed', material: null },
      { id: 'c2', number: '2', title: 'Quadratics', targetDate: null, status: 'pending', material: null },
    ],
    ...over,
  });

  it('computes safe percentages', () => {
    expect(progressPercent(3, 4)).toBe(75);
    expect(progressPercent(0, 0)).toBe(0);
    expect(progressPercent(5, 4)).toBe(100);
  });

  it('summarises syllabus completion across units', () => {
    expect(syllabusProgress([unit(), unit({ id: 'u2', chapters: [] })])).toEqual({ total: 2, completed: 1, percentage: 50 });
    expect(syllabusProgress([])).toEqual({ total: 0, completed: 0, percentage: 0 });
  });

  it('matches units by subject and class, tolerating label variants', () => {
    const units = [unit(), unit({ id: 'u2', subjectName: 'Science' }), unit({ id: 'u3', className: null, section: null })];
    expect(unitsForRow(units, 'Class 10 · A', 'Mathematics').map((u) => u.id).sort()).toEqual(['u1', 'u3']);
    expect(unitsForRow(units, '10-A', 'mathematics').map((u) => u.id).sort()).toEqual(['u1', 'u3']);
  });

  it('falls back to subject units when the class does not match', () => {
    const units = [unit({ className: 'Class 9', section: null })];
    expect(unitsForRow(units, 'Class 10 · A', 'Mathematics')).toHaveLength(1);
    expect(unitsForRow(units, 'Class 10 · A', 'History')).toHaveLength(0);
  });

  it('collects taught chapters only from completed logs with full labels', () => {
    const evidence = taughtChapters([
      log({ subject: 'Mathematics', className: 'Class 1', unitTitle: 'Unit 2', chapterTitle: 'Fractions', topicProgress: 100 }),
      log({ id: '2', subject: 'Mathematics', className: 'Class 1', unitTitle: 'Unit 2', chapterTitle: 'Geometry', topicProgress: 0 }),
      log({ id: '3', subject: 'Mathematics', className: 'Class 1', topic: 'free text', topicProgress: 100 }),
    ]);
    expect(evidence.size).toBe(1);
    expect(evidence.has(syllabusChapterKey('mathematics', 'class  1', 'unit 2', 'fractions') ?? '')).toBe(true);
    expect(syllabusChapterKey('Mathematics', 'Class 1', '', 'Fractions')).toBeNull();
  });

  it('ticks extra covered topics and counts effective progress with evidence', () => {
    const algebra = unit({
      id: 'alg',
      title: 'Algebra',
      className: 'Class 10',
      section: 'A',
      subjectName: 'Mathematics',
      chapters: [
        { id: 'a1', number: '1', title: 'Linear', targetDate: null, status: 'completed', material: null },
        { id: 'a2', number: '2', title: 'Quadratics', targetDate: null, status: 'pending', material: null },
        { id: 'a3', number: '3', title: 'Graphs', targetDate: null, status: 'pending', material: null },
      ],
    });
    // Stored only: 1 of 3.
    expect(effectiveProgress([algebra])).toEqual({ total: 3, completed: 1, percentage: 33 });
    // One period covers Quadratics (primary) + Graphs (also covered): 3 of 3.
    const evidence = taughtChapters([
      log({
        subject: 'Mathematics',
        className: 'Class 10',
        section: 'A',
        unitTitle: 'Algebra',
        chapterTitle: 'Quadratics',
        topic: 'Quadratics',
        completedTopics: ['Quadratics', 'Graphs'],
        topicProgress: 100,
      }),
    ]);
    expect(effectiveProgress([algebra], evidence)).toEqual({ total: 3, completed: 3, percentage: 100 });
    // Incomplete logs and free-text logs without unit/chapter add nothing.
    expect(taughtChapters([log({ topicProgress: 0 })]).size).toBe(0);
  });

  it('collapses unit and chapter into one breadcrumb and dedupes the topic', () => {
    expect(syllabusLines(log({ unitTitle: 'Unit 2', chapterTitle: 'Fractions', topic: 'Fractions', topicProgress: 100 }))).toEqual({
      breadcrumb: 'Unit 2 → Fractions',
      topic: '',
      done: true,
    });
    expect(syllabusLines(log({ unitTitle: '', chapterTitle: '', topic: 'Harappa', topicProgress: 0 }))).toEqual({
      breadcrumb: '',
      topic: 'Harappa',
      done: false,
    });
    expect(syllabusLines(log({ unitTitle: '', chapterTitle: '', topic: '', topicProgress: 0 }))).toBeNull();
  });

  it('folds same-subject logs of a day into one group', () => {
    const groups = groupLogsBySubject([
      log({ id: '1', subject: 'History', className: 'Class 2', section: 'Section A' }),
      log({ id: '2', subject: 'history', className: 'Class 2', section: 'Section A', topic: 'Other' }),
      log({ id: '3', subject: 'Mathematics', className: 'Class 1', section: 'Section B' }),
    ]);
    expect(groups.map((g) => [g.subject, g.logs.map((l) => l.id)])).toEqual([
      ['History', ['1', '2']],
      ['Mathematics', ['3']],
    ]);
  });
});

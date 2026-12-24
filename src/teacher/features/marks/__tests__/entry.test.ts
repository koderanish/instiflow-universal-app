import { buildEntries, cellKey, draftsFrom, entryProgress, hasChanges, invalidCells, shouldAutoAdvance, subjectProgressList, validateCell, type MarksSheet } from '../entry';

const sheet = (): MarksSheet => ({
  exam: { id: 1, name: 'Mid-term', status: 'ongoing' },
  classId: 6,
  className: 'Class 6',
  reason: null,
  subjects: [
    { examScheduleId: 10, subjectId: 1, subject: 'Maths', maxMarks: 100, editable: true },
    { examScheduleId: 11, subjectId: 2, subject: 'English', maxMarks: 50, editable: false },
  ],
  students: [
    {
      studentId: 1,
      student: 'Aarav',
      admissionNo: 'A1',
      rollNumber: 1,
      published: false,
      marks: [
        { examScheduleId: 10, marksObtained: 80, absent: false, remarks: '', editable: true },
        { examScheduleId: 11, marksObtained: null, absent: false, remarks: '', editable: false },
      ],
    },
    {
      studentId: 2,
      student: 'Diya',
      admissionNo: 'A2',
      rollNumber: 2,
      published: false,
      marks: [
        { examScheduleId: 10, marksObtained: null, absent: false, remarks: '', editable: true },
        { examScheduleId: 11, marksObtained: null, absent: false, remarks: '', editable: false },
      ],
    },
  ],
});

describe('marks entry', () => {
  it('starts from the saved values and sends nothing', () => {
    const s = sheet();
    const drafts = draftsFrom(s);
    expect(drafts[cellKey(1, 10)]).toEqual({ text: '80', absent: false });
    expect(buildEntries(s, drafts)).toEqual([]);
    expect(hasChanges(s, drafts)).toBe(false);
  });

  it('sends only the cells that changed', () => {
    const s = sheet();
    const drafts = draftsFrom(s);
    drafts[cellKey(2, 10)] = { text: '72.5', absent: false };
    expect(buildEntries(s, drafts)).toEqual([{ studentId: 2, examScheduleId: 10, marksObtained: 72.5 }]);
  });

  it('clears a paper when the cell is emptied', () => {
    const s = sheet();
    const drafts = draftsFrom(s);
    drafts[cellKey(1, 10)] = { text: '', absent: false };
    expect(buildEntries(s, drafts)).toEqual([{ studentId: 1, examScheduleId: 10, marksObtained: null }]);
  });

  it('marks absent', () => {
    const s = sheet();
    const drafts = draftsFrom(s);
    drafts[cellKey(2, 10)] = { text: '', absent: true };
    expect(buildEntries(s, drafts)).toEqual([{ studentId: 2, examScheduleId: 10, absent: true }]);
  });

  it('never sends read-only cells', () => {
    const s = sheet();
    const drafts = draftsFrom(s);
    drafts[cellKey(1, 11)] = { text: '40', absent: false };
    expect(buildEntries(s, drafts)).toEqual([]);
  });

  it('validates numbers and the maximum', () => {
    expect(validateCell('', 100)).toBeNull();
    expect(validateCell('80', 100)).toBeNull();
    expect(validateCell('80.5', 100)).toBeNull();
    expect(validateCell('101', 100)).toBe('Out of 100');
    expect(validateCell('abc', 100)).toBe('Enter a number');
    expect(validateCell('-3', 100)).toBe('Enter a number');
    expect(validateCell('1.234', 100)).toBe('Enter a number');
  });

  it('lists invalid editable cells only', () => {
    const s = sheet();
    const drafts = draftsFrom(s);
    drafts[cellKey(2, 10)] = { text: '150', absent: false };
    drafts[cellKey(1, 11)] = { text: '999', absent: false };
    expect(invalidCells(s, drafts)).toEqual([cellKey(2, 10)]);
  });

  it('moves on by itself only when the number cannot get longer', () => {
    expect(shouldAutoAdvance('6', 50)).toBe(true);
    expect(shouldAutoAdvance('4', 50)).toBe(false);
    expect(shouldAutoAdvance('45', 50)).toBe(true);
    expect(shouldAutoAdvance('85', 100)).toBe(true);
    expect(shouldAutoAdvance('10', 100)).toBe(false);
    expect(shouldAutoAdvance('100', 100)).toBe(true);
    expect(shouldAutoAdvance('0', 100)).toBe(false);
    expect(shouldAutoAdvance('7.', 10)).toBe(false);
    expect(shouldAutoAdvance('7.5', 10)).toBe(false);
    expect(shouldAutoAdvance('', 10)).toBe(false);
    expect(shouldAutoAdvance('99', 50)).toBe(false);
  });

  it('counts entered cells among the ones the teacher can edit', () => {
    const s = sheet();
    const drafts = draftsFrom(s);
    expect(entryProgress(s, drafts)).toEqual({ order: [cellKey(1, 10), cellKey(2, 10)], total: 2, entered: 1 });
    drafts[cellKey(2, 10)] = { text: '', absent: true };
    drafts[cellKey(1, 11)] = { text: '5', absent: false };
    expect(entryProgress(s, drafts).entered).toBe(2);
  });

  it('derives per-subject card states from saved data', () => {
    const s = sheet();
    expect(subjectProgressList(s)).toEqual([
      { examScheduleId: 10, subjectId: 1, subject: 'Maths', maxMarks: 100, editable: true, total: 2, entered: 1, state: 'draft' },
      { examScheduleId: 11, subjectId: 2, subject: 'English', maxMarks: 50, editable: false, total: 2, entered: 0, state: 'pending' },
    ]);
  });

  it('marks a subject submitted only when every student is complete', () => {
    const s = sheet();
    const drafts = draftsFrom(s);
    drafts[cellKey(2, 10)] = { text: '', absent: true };
    const progress = subjectProgressList(s, drafts);
    const maths = progress[0]!;
    const english = progress[1]!;
    expect(maths.state).toBe('submitted');
    expect(maths.entered).toBe(2);
    expect(english.state).toBe('pending');
  });

  it('counts absent as entered and keeps read-only completion visible', () => {
    const s = sheet();
    // English is read-only here but its completion still counts for reviewers.
    const drafts = { ...draftsFrom(s), [cellKey(1, 11)]: { text: '44', absent: false } };
    const english = subjectProgressList(s, drafts)[1]!;
    expect(english).toMatchObject({ total: 2, entered: 1, state: 'draft', editable: false });
  });
});

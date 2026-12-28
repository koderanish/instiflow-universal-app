/**
 * Pure logic for the marks entry screen. No React, so it is unit tested.
 * Mirrors GET /api/results/marks-sheet and POST /api/results/marks.
 */

export interface SheetSubject {
  examScheduleId: number;
  subjectId: number;
  subject: string;
  maxMarks: number;
  /** True when the signed-in teacher may grade this subject for at least one student. */
  editable: boolean;
}

export interface SheetMark {
  examScheduleId: number;
  marksObtained: number | null;
  absent: boolean;
  remarks: string;
  editable: boolean;
}

export interface SheetStudent {
  studentId: number;
  student: string;
  admissionNo: string | null;
  rollNumber: number | null;
  published: boolean;
  marks: SheetMark[];
}

export interface MarksSheet {
  exam: { id: number; name: string; status: string | null };
  classId: number;
  className: string;
  subjects: SheetSubject[];
  students: SheetStudent[];
  reason: string | null;
}

export interface MarkPayload {
  studentId: number;
  examScheduleId: number;
  marksObtained?: number | null;
  absent?: boolean;
}

/** What the teacher has typed for one cell. `text` is the raw input, `absent` the Absent toggle. */
export interface CellDraft {
  text: string;
  absent: boolean;
}

export type Drafts = Record<string, CellDraft>;

export const cellKey = (studentId: number, examScheduleId: number): string => `${studentId}:${examScheduleId}`;

/** Card state on the Marks page, derived from saved data: complete means Submitted. */
export type SubjectCardState = 'pending' | 'draft' | 'submitted';

export interface SubjectCardProgress {
  examScheduleId: number;
  subjectId: number;
  subject: string;
  maxMarks: number;
  editable: boolean;
  total: number;
  entered: number;
  state: SubjectCardState;
}

/** Per-subject completion from what is SAVED (drafts start from saved, so pass draftsFrom(sheet)). Counts every student cell so class teachers see true completion; `editable` says whether this teacher may act. */
export const subjectProgressList = (sheet: MarksSheet, drafts?: Drafts): SubjectCardProgress[] => {
  const live: Drafts = drafts ?? draftsFrom(sheet);
  return sheet.subjects.map((s) => {
    let total = 0;
    let entered = 0;
    let editableCells = 0;
    for (const student of sheet.students) {
      const mark = student.marks.find((m) => m.examScheduleId === s.examScheduleId);
      if (!mark) continue;
      total += 1;
      if (mark.editable) editableCells += 1;
      const draft = live[cellKey(student.studentId, mark.examScheduleId)];
      if (draft && (draft.absent || draft.text.trim() !== '')) entered += 1;
    }
    const state: SubjectCardState = total > 0 && entered >= total ? 'submitted' : entered > 0 ? 'draft' : 'pending';
    return {
      examScheduleId: s.examScheduleId,
      subjectId: s.subjectId,
      subject: s.subject,
      maxMarks: s.maxMarks,
      editable: s.editable && editableCells > 0,
      total,
      entered,
      state,
    };
  });
};

const textOf = (mark: SheetMark): string =>
  mark.absent || mark.marksObtained === null ? '' : String(mark.marksObtained);

/** Starting drafts: exactly what is saved on the server. */
export const draftsFrom = (sheet: MarksSheet): Drafts => {
  const drafts: Drafts = {};
  for (const student of sheet.students) {
    for (const mark of student.marks) {
      drafts[cellKey(student.studentId, mark.examScheduleId)] = { text: textOf(mark), absent: mark.absent };
    }
  }
  return drafts;
};

/** Error text for one typed value, or null when it is fine (or empty). */
export const validateCell = (text: string, maxMarks: number): string | null => {
  const trimmed = text.trim();
  if (trimmed === '') return null;
  if (!/^\d+(\.\d{1,2})?$/.test(trimmed)) return 'Enter a number';
  if (Number(trimmed) > maxMarks) return `Out of ${maxMarks}`;
  return null;
};

/**
 * Cells that would be rejected, so the Save button can stay off. Only the
 * subjects on this sheet count: a focused one-subject view still carries the
 * other subjects' marks on each student, and validating those against a
 * missing maximum (0) blocked partial Save Draft with a phantom error.
 * Blank cells are fine — Save Draft may be partial.
 */
export const invalidCells = (sheet: MarksSheet, drafts: Drafts): string[] => {
  const maxBySchedule = new Map(sheet.subjects.map((s) => [s.examScheduleId, s.maxMarks]));
  const bad: string[] = [];
  for (const student of sheet.students) {
    for (const mark of student.marks) {
      const max = maxBySchedule.get(mark.examScheduleId);
      if (max === undefined) continue;
      const key = cellKey(student.studentId, mark.examScheduleId);
      const draft = drafts[key];
      if (!draft || draft.absent || !mark.editable) continue;
      if (validateCell(draft.text, max) !== null) bad.push(key);
    }
  }
  return bad;
};

/**
 * Only the cells the teacher changed, in the shape the backend expects.
 * An emptied cell clears that paper (`marksObtained: null`). Read-only cells are never sent.
 */
export const buildEntries = (sheet: MarksSheet, drafts: Drafts): MarkPayload[] => {
  const onSheet = new Set(sheet.subjects.map((s) => s.examScheduleId));
  const entries: MarkPayload[] = [];
  for (const student of sheet.students) {
    for (const mark of student.marks) {
      if (!mark.editable || !onSheet.has(mark.examScheduleId)) continue;
      const draft = drafts[cellKey(student.studentId, mark.examScheduleId)];
      if (!draft) continue;
      const unchanged = draft.absent === mark.absent && (draft.absent || draft.text.trim() === textOf(mark));
      if (unchanged) continue;
      const base = { studentId: student.studentId, examScheduleId: mark.examScheduleId };
      if (draft.absent) {
        entries.push({ ...base, absent: true });
      } else if (draft.text.trim() === '') {
        entries.push({ ...base, marksObtained: null });
      } else {
        entries.push({ ...base, marksObtained: Number(draft.text.trim()) });
      }
    }
  }
  return entries;
};

/** True when any editable cell differs from what is saved. */
export const hasChanges = (sheet: MarksSheet, drafts: Drafts): boolean => buildEntries(sheet, drafts).length > 0;

/** Class name for the screen subtitle. */
export const sheetTitle = (sheet: MarksSheet): string => `${sheet.exam.name}, ${sheet.className}`;

/**
 * True when what was typed cannot get any longer, so the cursor can move to the next student by
 * itself. For a paper out of 50, "6" is complete (60 is too big) but "4" is not (it could be 45).
 * Typing a decimal point is always the teacher's call, so it never auto-advances.
 */
export const shouldAutoAdvance = (text: string, maxMarks: number): boolean => {
  const trimmed = text.trim();
  if (!/^\d+$/.test(trimmed)) return false;
  const value = Number(trimmed);
  if (value > maxMarks) return false;
  return value * 10 > maxMarks;
};

export interface EntryProgress {
  /** Keys of every cell the teacher can type into, in reading order. */
  order: string[];
  /** Editable cells — the Submit gate. */
  total: number;
  /** Editable cells that have a number typed or are marked Absent. */
  entered: number;
  /** Every cell on this sheet, published/read-only rows included — the honest footer count. */
  allTotal: number;
  /** Every cell with a mark or Absent, read-only rows included. */
  allEntered: number;
}

export const entryProgress = (sheet: MarksSheet, drafts: Drafts): EntryProgress => {
  const onSheet = new Set(sheet.subjects.map((s) => s.examScheduleId));
  const editableSchedules = new Set(sheet.subjects.filter((s) => s.editable).map((s) => s.examScheduleId));
  const order: string[] = [];
  let entered = 0;
  let allTotal = 0;
  let allEntered = 0;
  for (const student of sheet.students) {
    for (const mark of student.marks) {
      if (!onSheet.has(mark.examScheduleId)) continue;
      allTotal += 1;
      const key = cellKey(student.studentId, mark.examScheduleId);
      const draft = drafts[key];
      const filled = draft ? draft.absent || draft.text.trim() !== '' : mark.absent || mark.marksObtained !== null;
      if (filled) allEntered += 1;
      if (!mark.editable || !editableSchedules.has(mark.examScheduleId)) continue;
      order.push(key);
      if (filled) entered += 1;
    }
  }
  return { order, total: order.length, entered, allTotal, allEntered };
};

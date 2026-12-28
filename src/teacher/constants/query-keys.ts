/**
 * Centralized TanStack Query cache keys.
 * Key structure: [resource, ...scope, ...params]
 */
export const queryKeys = {
  auth: {
    me: ['auth', 'me'] as const,
  },
  attendance: {
    all: ['attendance'] as const,
    day: (classId: number, date: string, sectionId?: number | null) => ['attendance', 'day', classId, date, sectionId ?? 0] as const,
    taken: (date: string) => ['attendance', 'taken', date] as const,
  },
  classes: {
    all: ['classes'] as const,
    detail: (id: number) => ['classes', 'detail', id] as const,
  },
  assignments: {
    all: ['assignments'] as const,
    detail: (id: number | string) => ['assignments', 'detail', String(id)] as const,
    submissions: (id: number | string) => ['assignments', 'submissions', String(id)] as const,
  },
  classLogs: {
    all: ['class-logs'] as const,
  },
  pay: {
    all: ['pay'] as const,
  },
  duties: {
    all: ['duties'] as const,
  },
  exams: {
    all: ['exams'] as const,
    schedule: (examId: number) => ['exams', 'schedule', examId] as const,
  },
  attendanceHistory: {
    month: (classId: number, from: string, to: string, sectionId?: number | null) =>
      ['attendance', 'history', classId, from, to, sectionId ?? 0] as const,
  },
  marks: {
    sheet: (examId: number, classId: number, sectionId?: number | null) => ['marks', 'sheet', examId, classId, sectionId ?? 0] as const,
    /**
     * Prefix covering every section sheet (and the Marks cards variant,
     * which appends 'cards') for one exam+class. Invalidating
     * sheet(exam, class) alone only matched section 0, so a saved section
     * sheet stayed stale on reopen.
     */
    forExamClass: (examId: number, classId: number) => ['marks', 'sheet', examId, classId] as const,
    all: ['marks', 'sheet'] as const,
  },
  leave: {
    all: ['leave'] as const,
    mine: ['leave', 'mine'] as const,
  },
  students: {
    remarks: (id: number) => ['students', 'remarks', id] as const,
    attendanceSummary: (id: number, days: number) => ['students', 'attendance-summary', id, days] as const,
  },
  inbox: {
    all: ['inbox'] as const,
    list: ['inbox', 'list'] as const,
    thread: (id: string) => ['inbox', 'thread', id] as const,
  },
  notices: {
    all: ['notices'] as const,
  },
  curriculum: {
    all: ['curriculum'] as const,
    subject: (subjectId: number) => ['curriculum', subjectId] as const,
  },
  syllabus: {
    all: ['syllabus'] as const,
    filtered: (filters: { subject?: string; className?: string }) =>
      ['syllabus', 'filtered', filters] as const,
  },
} as const;

/**
 * Business model wire types for endpoints verified against the InstiFlow backend.
 *
 * Only fields the backend actually returns are typed here. When new endpoints
 * are integrated, extend these types from the real backend contracts — never
 * invent fields the API does not return.
 */

/** Class record from GET /api/classes and GET /api/classes/:id. */
/** One section of a class that the teacher is class teacher of (GET /api/teachers/me/classes). */
export interface ClassTeacherSection {
  id: number;
  name: string;
  student_count: number;
}

/** One section of a class (GET /api/teachers/me/classes). Missing on an older backend. */
export interface ClassSectionInfo {
  id: number;
  name: string;
  student_count: number;
  class_teacher: boolean;
  teaches: boolean;
}

export interface SchoolClass {
  id: number;
  name: string;
  section: string | null;
  code: string | null;
  level: string | null;
  students_count: number | null;
  /** Subjects this teacher takes in the class (GET /api/teachers/me/classes only). */
  subjects?: string[];
  /** The same subjects with their ids (GET /api/teachers/me/classes only; optional on older backends). */
  subject_list?: { id: number; name: string }[];
  /** Sections of this class the teacher is assigned to; null means the whole class. */
  assigned_section_ids?: number[] | null;
  /** False when the teacher is only the class teacher here. Undefined (old backend) counts as teaching. */
  teaches?: boolean;
  /** True when the teacher is the class teacher of this class. Undefined (old backend) counts as yes. */
  is_class_teacher?: boolean;
  /** Sections of this class the teacher is the class teacher of. */
  class_teacher_section_ids?: number[];
  /** The sections she is class teacher of, with active student counts. Missing on an older backend. */
  class_teacher_sections?: ClassTeacherSection[];
  /** All sections of the class with role flags. Missing on an older backend. */
  sections?: ClassSectionInfo[];
  status: string | null;
}

/** Notice record from GET /api/notices. */
export interface Notice {
  id: number;
  title: string;
  content: string;
  audience_type: string | null;
  /** New targeting system: 'classes' | 'groups' | 'parents' */
  target_type: string | null;
  /** IDs of selected classes, groups, or parent user_ids */
  target_ids: number[] | null;
  category: string | null;
  status: string | null;
  priority: string | null;
  published_at: string | null;
  created_by: number | null;
  created_by_name: string | null;
  total_recipients: number | null;
  created_at: string | null;
}

/** Exam record from GET /api/exams. */
export interface Exam {
  id: number;
  name: string;
  start_date: string | null;
  end_date: string | null;
  status: string | null;
  academic_year_id?: number | null;
  year_name?: string | null;
}

/** Chapter within a syllabus unit, from GET /api/syllabus. */
export interface SyllabusChapter {
  id: string;
  number: string | null;
  title: string;
  targetDate: string | null;
  status: string | null;
  material: string | null;
}

/** Syllabus unit from GET /api/syllabus (chapters nested). */
export interface SyllabusUnit {
  id: string;
  number: string | null;
  title: string;
  chaptersCount: number | null;
  progressPercent: number | null;
  status: string | null;
  targetDate: string | null;
  subjectName: string | null;
  className: string | null;
  section: string | null;
  academicYear: string | null;
  chapters: SyllabusChapter[];
}


/** Assignment from GET /api/assignments (bigint ids and NUMERIC columns arrive as strings). */
export type AssignmentStatus = 'draft' | 'active' | 'closed';

export type Assignment = {
  id: number | string;
  title: string;
  description: string | null;
  class_id: number | string;
  class_name: string;
  subject_id: number | string | null;
  subject_name: string | null;
  teacher_id: number | string | null;
  due_date: string | null;
  max_marks: string | number | null;
  status: AssignmentStatus;
  total_students: number;
  submitted_count: number;
  graded_count: number;
  created_at: string;
  updated_at: string;
};

export type SubmissionStatus = 'pending' | 'submitted' | 'late' | 'graded' | 'not_completed';

export type SubmissionRow = {
  student_id: number | string;
  full_name: string;
  admission_no: string | null;
  status: SubmissionStatus;
  submitted_at: string | null;
  marks: string | number | null;
  feedback: string | null;
  graded_at: string | null;
};

export type AssignmentSubmissions = {
  assignment: Assignment;
  submissions: SubmissionRow[];
};


/** A recorded teaching log for one class period (mapped from GET /api/class-logs). */
export type ClassLogEntry = {
  id: string;
  /** ISO date 'YYYY-MM-DD'. */
  date: string;
  /** e.g. '09 Sep 2026'. */
  displayDate: string;
  /** 'Today', 'Yesterday' or a weekday name. */
  dayLabel: string;
  /** e.g. '09:00 AM'. */
  time: string;
  className: string;
  section: string;
  subject: string;
  timetableSlotId: number | null;
  homework: string;
  unitTitle: string;
  chapterTitle: string;
  topic: string;
  /** Titles of chapters marked as covered in this lesson. */
  completedTopics: string[];
  topicProgress: number;
  notes: string;
  createdAt: string;
};

export type NewClassLogEntry = Omit<ClassLogEntry, 'id' | 'createdAt' | 'displayDate' | 'dayLabel'>;

/** Own payslip row from GET /api/payroll/my (every status, newest first). */
export interface MyPayslip {
  id: string;
  employeeId: number | string | null;
  name: string;
  department: string | null;
  basicPay: string | number | null;
  extraPay: string | number | null;
  deductions: string | number | null;
  netPay: string | number | null;
  status: string;
  month: string | null;
  source?: string | null;
  breakdown?: {
    lines?: { label: string; amount: number; source: string }[];
    workingDays?: number;
    paidDays?: number;
    unpaidDays?: number;
    perDayRate?: number;
  } | null;
  createdAt: string;
}

import type { MarkPayload, MarksSheet } from '@teacher/features/marks/entry';
import type { ApiClient } from '../client';

/** Result row from GET /api/results (verified wire shape). */
export interface ResultRow {
  id: string;
  studentId: number;
  student: string;
  admissionNo: string | null;
  rollNumber: number | null;
  classId: number;
  className: string;
  examId: number;
  exam: string;
  totalMarks: number | null;
  maxTotal: number | null;
  percentage: number | null;
  grade: string | null;
  status: string | null;
}

/**
 * Results service — REAL InstiFlow backend contract:
 * - GET /api/results -> ResultRow[] (teacher-readable, verified 200)
 * - GET /api/results/marks-sheet, POST /api/results/marks (marks entry)
 */
export function createResultsService(client: ApiClient) {
  return {
    list(params?: { limit?: number; offset?: number }): Promise<ResultRow[]> {
      return client.get<ResultRow[]>('/results', params).then((rows) => rows ?? []);
    },

    /** Subjects, students and saved marks for one exam, class and optional section (GET /api/results/marks-sheet). */
    marksSheet(params: { examId: number; classId: number; sectionId?: number }): Promise<MarksSheet | undefined> {
      return client.get<MarksSheet>('/results/marks-sheet', params);
    },

    /** Saves the changed marks; teachers are limited to their own subjects (POST /api/results/marks). */
    saveMarks(body: { examId: number; classId: number; marks: MarkPayload[] }): Promise<{ saved: number; cleared: number; recalculated: number }> {
      return client.post('/results/marks', body);
    },

    /** Recalculates totals; class teachers and admins only (POST /api/results/recalculate). */
    recalculate(body: { examId: number; classId: number; sectionId?: number }): Promise<{ recalculated: number }> {
      return client.post('/results/recalculate', body);
    },

    /** Publishes the result to parents at once; class teachers and admins only (POST /api/results/publish). */
    publish(body: { examId: number; classId: number; sectionId?: number }): Promise<{ published: number }> {
      return client.post('/results/publish', body);
    },
  };
}

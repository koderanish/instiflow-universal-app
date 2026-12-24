import { mapExamSchedule, type ExamSlot } from '@teacher/features/exams/schedule';
import type { Exam } from '@teacher/types/models';
import type { ApiClient } from '../client';
import { normalizeExam } from '../normalize';

/**
 * Exams service — REAL InstiFlow backend contract:
 * - GET /api/exams -> Exam[] (institution-scoped by the backend; readable by teachers)
 * - GET /api/exams/:examId/schedules -> subject schedule rows (mapped tolerantly, see features/exams/schedule)
 *
 * The mobile milestone only consumes the read endpoint; write operations remain
 * with the school-admin web app.
 */
export function createExamsService(client: ApiClient) {
  return {
    async list(params?: { academicYear?: string }): Promise<Exam[]> {
      const rows = await client.get<Exam[]>('/exams', params?.academicYear ? { academicYear: params.academicYear } : undefined);
      return (rows ?? []).map(normalizeExam);
    },

    async schedule(examId: number): Promise<ExamSlot[]> {
      return mapExamSchedule(await client.get<unknown>('/exams/' + examId + '/schedules'));
    },
  };
}

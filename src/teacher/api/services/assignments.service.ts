import { encodeSegment } from '@shared/utils/api-path';
import type { Assignment, AssignmentStatus, AssignmentSubmissions, SubmissionRow, SubmissionStatus } from '@teacher/types/models';
import type { ApiClient } from '../client';

export type AssignmentInput = {
  title?: string;
  description?: string | null;
  class_id?: number | string;
  subject_id?: number | string | null;
  /** Assigned section, validated by the backend scope check. */
  section_id?: number | string | null;
  due_date?: string | null;
  max_marks?: number | null;
  status?: AssignmentStatus;
};

export type GradeInput = {
  marks?: number | null;
  feedback?: string | null;
  status?: SubmissionStatus;
};

/**
 * Assignments service — REAL InstiFlow backend contract (backend/src/modules/school/assignments):
 * - GET    /api/assignments?class_id=&status=         -> Assignment[]   (teachers: own only)
 * - POST   /api/assignments                           -> Assignment
 * - GET    /api/assignments/:id                       -> Assignment
 * - PUT    /api/assignments/:id                       -> Assignment
 * - DELETE /api/assignments/:id
 * - GET    /api/assignments/:id/submissions           -> { assignment, submissions[] } (every class student; default pending)
 * - PUT    /api/assignments/:id/submissions/:studentId -> SubmissionRow
 */
export function createAssignmentsService(client: ApiClient) {
  return {
    list(params?: { classId?: number | string; status?: AssignmentStatus }): Promise<Assignment[]> {
      const query: Record<string, string> = {};
      if (params?.classId) query.class_id = String(params.classId);
      if (params?.status) query.status = params.status;
      return client.get<Assignment[]>('/assignments', query).then((rows) => rows ?? []);
    },
    detail(id: number | string): Promise<Assignment | undefined> {
      return client.get<Assignment>(`/assignments/${encodeSegment(id)}`);
    },
    create(input: AssignmentInput): Promise<Assignment> {
      return client.post<Assignment>('/assignments', input);
    },
    update(id: number | string, input: AssignmentInput): Promise<Assignment> {
      return client.put<Assignment>(`/assignments/${encodeSegment(id)}`, input);
    },
    remove(id: number | string): Promise<void> {
      return client.delete<void>(`/assignments/${encodeSegment(id)}`);
    },
    submissions(id: number | string): Promise<AssignmentSubmissions | undefined> {
      return client.get<AssignmentSubmissions>(`/assignments/${encodeSegment(id)}/submissions`);
    },
    grade(id: number | string, studentId: number | string, input: GradeInput): Promise<SubmissionRow> {
      return client.put<SubmissionRow>(
        `/assignments/${encodeSegment(id)}/submissions/${encodeSegment(studentId)}`,
        input,
      );
    },
  };
}

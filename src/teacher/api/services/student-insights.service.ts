import { mapAttendanceSummary, type StudentAttendanceSummary } from '@teacher/features/attendance/student-summary';
import { mapRemarkList, type Remark, type RemarkKind } from '@teacher/features/remarks/model';
import type { ApiClient } from '../client';

/**
 * Per-student teacher insights:
 * - GET    /api/students/:id/remarks
 * - POST   /api/students/:id/remarks { kind, text }
 * - DELETE /api/students/:id/remarks/:remarkId
 * - GET    /api/attendance/student/:id/summary?days=90
 */
export function createStudentInsightsService(client: ApiClient) {
  return {
    async remarks(studentId: number): Promise<Remark[]> {
      return mapRemarkList(await client.get<unknown>('/students/' + studentId + '/remarks'));
    },

    async addRemark(studentId: number, body: { kind: RemarkKind; text: string }): Promise<void> {
      await client.post<unknown>('/students/' + studentId + '/remarks', body);
    },

    async deleteRemark(studentId: number, remarkId: number): Promise<void> {
      await client.delete<unknown>('/students/' + studentId + '/remarks/' + remarkId);
    },

    async attendanceSummary(studentId: number, days: number): Promise<StudentAttendanceSummary> {
      return mapAttendanceSummary(await client.get<unknown>('/attendance/student/' + studentId + '/summary', { days }));
    },
  };
}

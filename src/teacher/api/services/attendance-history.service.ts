import { mapHistoryRecords, type HistoryRecord } from '@teacher/features/attendance/history';
import type { ApiClient } from '../client';

/**
 * Attendance history:
 * - GET /api/attendance?class_id&section_id&date_from&date_to -> one row per student per day
 *   ({ attendance_date, status, student_id, ... }); grouped into days in features/attendance/history.
 */
export function createAttendanceHistoryService(client: ApiClient) {
  return {
    async list(params: { classId: number; sectionId?: number; from: string; to: string }): Promise<HistoryRecord[]> {
      return mapHistoryRecords(await client.get<unknown>('/attendance', { class_id: params.classId, section_id: params.sectionId, date_from: params.from, date_to: params.to }));
    },
  };
}

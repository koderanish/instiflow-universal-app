import type { ApiClient } from '../client';

/**
 * Attendance service — REAL InstiFlow backend contracts (verified):
 * - GET  /api/students?class_id=   -> roster (teacher-readable)
 * - POST /api/attendance/bulk      -> records: [{ student_id, class_id,
 *      attendance_date: 'YYYY-MM-DD', status: 'present'|'absent'|'late' }]
 *    statuses verified from backend service SQL filters.
 * - GET  /api/attendance?class_id=&date=&date_from=&date_to=&status= -> saved rows
 *    (`SELECT a.*, student_name, admission_no`). The backend also stores 'leave' for students,
 *    so a row's status is kept as a plain string here.
 */
export type AttendanceStatus = 'present' | 'absent' | 'late';

export interface BulkAttendanceRecord {
  student_id: number;
  class_id: number;
  attendance_date: string;
  status: AttendanceStatus;
}

/** A saved attendance row. Only the columns the app relies on are typed; timestamps may be absent. */
export interface AttendanceRecord {
  id: number;
  student_id: number;
  class_id: number | null;
  attendance_date: string;
  status: string;
  created_at?: string | null;
  updated_at?: string | null;
}

export interface AttendanceListParams {
  classId?: number;
  /** Only the students actively allocated to this section. */
  sectionId?: number;
  /** `YYYY-MM-DD` */
  date?: string;
  dateFrom?: string;
  dateTo?: string;
  status?: string;
}

export function createAttendanceService(client: ApiClient) {
  return {
    async list(params: AttendanceListParams = {}): Promise<AttendanceRecord[]> {
      const rows = await client.get<AttendanceRecord[] | null>('/attendance', {
        class_id: params.classId,
        section_id: params.sectionId,
        date: params.date,
        date_from: params.dateFrom,
        date_to: params.dateTo,
        status: params.status,
      });
      return rows ?? [];
    },
    async markBulk(records: BulkAttendanceRecord[]): Promise<unknown> {
      return client.post<unknown>('/attendance/bulk', { records });
    },
  };
}

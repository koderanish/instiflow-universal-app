import type { ApiClient } from '../client';

/** Timetable slot from GET /api/timetable (verified wire shape). */
export interface TimetableSlot {
  id: number;
  academicYear: string | null;
  classLevel: string | null;
  section: string | null;
  day: string;
  periodId: string | null;
  subject: string | null;
  teacher: string | null;
  teacherId: number | null;
  /** Class id, once the backend sends it (either spelling). */
  classId?: number | null;
  class_id?: number | null;
  /** Section id, once the backend sends it (either spelling). */
  sectionId?: number | null;
  section_id?: number | null;
  /** Subject id, once the backend sends it (either spelling). */
  subjectId?: number | null;
  subject_id?: number | null;
  /** The slot's own period times, sent by the backend alongside the period definition. */
  startTime?: string | null;
  endTime?: string | null;
  room: string | null;
  status: string | null;
}

/** Period definition from GET /api/timetable/periods (verified wire shape). */
export interface TimetablePeriod {
  id: string;
  name: string;
  startTime: string;
  endTime: string;
  isBreak: boolean;
}

/**
 * Timetable service — REAL InstiFlow backend contracts:
 * - GET /api/teachers/me/timetable -> TimetableSlot[] (only this teacher's slots)
 * The institution-wide /api/timetable list is never used as a fallback.
 * - GET /api/timetable/periods  -> TimetablePeriod[] (verified 200; includes breaks)
 */
export function createTimetableService(client: ApiClient) {
  return {
    list(): Promise<TimetableSlot[]> {
      return client.get<TimetableSlot[]>('/teachers/me/timetable').then((rows) => rows ?? []);
    },

    periods(): Promise<TimetablePeriod[]> {
      return client.get<TimetablePeriod[]>('/timetable/periods').then((rows) => rows ?? []);
    },
  };
}

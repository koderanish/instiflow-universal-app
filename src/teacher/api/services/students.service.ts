import type { ApiClient } from '../client';

/** Student record from GET /api/students (verified wire shape). */
export interface StudentRecord {
  id: number;
  admission_no: string | null;
  full_name: string;
  gender: string | null;
  dob: string | null;
  status: string | null;
  class_id: number | null;
}

/**
 * Students service — REAL InstiFlow backend contract:
 * - GET /api/students?class_id=&section_id=&search=&limit=&offset=  -> StudentRecord[] (teacher-readable, verified 200)
 */
export function createStudentsService(client: ApiClient) {
  return {
    detail(id: number): Promise<StudentRecord | undefined> {
      return client.get<StudentRecord>('/students/' + id);
    },

    list(params?: { classId?: number; sectionId?: number; search?: string; limit?: number; offset?: number }): Promise<StudentRecord[]> {
      const query: Record<string, string> = {};
      if (params?.limit !== undefined) query.limit = String(params.limit);
      if (params?.offset !== undefined) query.offset = String(params.offset);
      if (params?.classId !== undefined) query.class_id = String(params.classId);
      if (params?.sectionId !== undefined) query.section_id = String(params.sectionId);
      if (params?.search) query.search = params.search;
      return client.get<StudentRecord[]>('/students', query).then((rows) => rows ?? []);
    },
  };
}

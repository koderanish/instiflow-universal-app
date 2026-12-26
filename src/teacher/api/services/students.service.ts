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

export interface CreateStudentPayload {
  full_name: string;
  admission_no: string;
  class_id: number;
  section_id?: number;
  roll_number?: number;
  gender?: 'male' | 'female' | 'other';
  guardian_name?: string;
  guardian_relation?: 'Father' | 'Mother' | 'Guardian';
  parent_phone?: string;
}

/**
 * Students service — REAL InstiFlow backend contract:
 * - GET  /api/students?class_id=&section_id=&search=&limit=&offset=  -> StudentRecord[]
 * - POST /api/students                                               -> StudentRecord (class teacher when permitted)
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

    create(payload: CreateStudentPayload): Promise<StudentRecord | undefined> {
      return client.post<StudentRecord>('/students', payload);
    },
  };
}

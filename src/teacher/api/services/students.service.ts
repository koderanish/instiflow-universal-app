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
}

export interface GuardianSearchRecord {
  id: string;
  name: string;
  mobile: string;
  email: string;
  relation: string;
}

export interface CreateGuardianPayload {
  name: string;
  mobile: string;
  email?: string;
  relation: 'Father' | 'Mother' | 'Guardian' | 'Other';
  linked_student_ids: Array<{ student_id: number; relation: string }>;
}

/**
 * Students & Guardians service — REAL InstiFlow backend contract (matches Admin Panel):
 * - GET  /api/students?class_id=&section_id=&search=&limit=&offset=  -> StudentRecord[]
 * - POST /api/students                                               -> StudentRecord (admits + enrolls)
 * - GET  /api/guardians?search=...                                   -> GuardianSearchRecord[]
 * - POST /api/guardians                                              -> { id } (creates & links)
 * - POST /api/guardians/:id/link-student                             -> links existing guardian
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

    searchGuardians(search: string): Promise<GuardianSearchRecord[]> {
      return client.get<GuardianSearchRecord[]>('/guardians', { search }).then((rows) => rows ?? []);
    },

    createGuardian(payload: CreateGuardianPayload): Promise<{ id: number } | undefined> {
      return client.post<{ id: number }>('/guardians', payload);
    },

    linkGuardianStudent(guardianId: string, payload: { student_id: number; relation: string }): Promise<unknown> {
      return client.post<unknown>(`/guardians/${guardianId}/link-student`, payload);
    },
  };
}

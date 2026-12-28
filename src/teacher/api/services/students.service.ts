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
  roll_number?: number | null;
}

export interface CreateStudentPayload {
  full_name: string;
  /** Class-teacher create is section-scoped; class_id is legacy/optional. */
  class_id?: number;
  section_id?: number;
  gender?: 'male' | 'female' | 'other';
  dob?: string;
  guardian_name?: string;
  guardian_mobile?: string;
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
 * - GET  /api/dynamic/student/admission_no/next-number               -> { nextValue }
 * - GET  /api/students?class_id=&section_id=&search=&limit=&offset=  -> StudentRecord[]
 * - POST /api/students                                               -> StudentRecord (auto admission_no + auto roll_number,
 *   no fees; duplicate -> 409 DUPLICATE_STUDENT; guardian_name/guardian_mobile optional)
 * - POST /api/students/bulk { section_id, students: [{ full_name, gender?, dob? }] } (max 100)
 *                                                                    -> { added, skipped, failed, counts, fees_skipped: true }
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

    nextAdmissionNumber(): Promise<{ nextValue: string | null } | undefined> {
      return client.get<{ nextValue: string | null }>('/dynamic/student/admission_no/next-number');
    },

    create(payload: CreateStudentPayload): Promise<StudentRecord | undefined> {
      return client.post<StudentRecord>('/students', payload);
    },

    createBulk(
      sectionId: number,
      students: Array<{ full_name: string; gender?: 'male' | 'female' | 'other'; dob?: string }>,
    ): Promise<unknown> {
      return client.post<unknown>('/students/bulk', { section_id: sectionId, students });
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

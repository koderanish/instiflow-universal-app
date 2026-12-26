import { encodeSegment } from '@shared/utils/api-path';
import type { SchoolClass } from '@teacher/types/models';
import type { ApiClient } from '../client';
import { withNotFoundFallback } from '../fallback';
import { normalizeClass } from '../normalize';

/**
 * Classes service — REAL InstiFlow backend contract:
 * - GET /api/teachers/me/classes -> SchoolClass[] (+ subjects, roles), only this teacher's classes
 * - GET /api/classes      -> SchoolClass[] (institution-wide). Used ONLY when the teacher endpoint answers 404 (not
 *   deployed). Any other failure is thrown so the screen shows its error state: a teacher must never be shown the whole school.
 * - GET /api/classes/:id  -> SchoolClass
 */
export function createClassesService(client: ApiClient) {
  return {
    async list(): Promise<SchoolClass[]> {
      const rows = await withNotFoundFallback(
        () => client.get<SchoolClass[]>('/teachers/me/classes'),
        () => client.get<SchoolClass[]>('/classes'),
      );
      return (rows ?? []).map(normalizeClass);
    },

    async detail(id: number): Promise<SchoolClass | undefined> {
      const row = await client.get<SchoolClass>(`/classes/${encodeSegment(id)}`);
      return row === undefined ? undefined : normalizeClass(row);
    },

    createSubject(payload: { name: string; code?: string; classId: number }): Promise<{ id: string; name: string } | undefined> {
      return client.post<{ id: string; name: string }>('/subjects', payload);
    },
  };
}

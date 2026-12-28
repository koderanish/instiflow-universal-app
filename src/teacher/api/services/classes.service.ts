import { encodeSegment } from '@shared/utils/api-path';
import type { SchoolClass } from '@teacher/types/models';
import type { ApiClient } from '../client';
import { normalizeClass } from '../normalize';

/**
 * Classes service — REAL InstiFlow backend contract:
 * - GET /api/teachers/me/classes -> SchoolClass[] (+ subjects, roles), only this teacher's classes
 * The institution-wide /api/classes list is never used as a fallback: if the
 * teacher endpoint fails, the screen shows an error instead of leaking scope.
 * - GET /api/classes/:id  -> SchoolClass
 */
export function createClassesService(client: ApiClient) {
  return {
    async list(): Promise<SchoolClass[]> {
      const rows = await client.get<SchoolClass[]>('/teachers/me/classes');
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

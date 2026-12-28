import { encodeSegment } from '@shared/utils/api-path';
import type { SyllabusUnit } from '@teacher/types/models';
import type { ApiClient } from '../client';

export interface CurriculumTopic {
  id: string;
  title: string;
  /** 'not_started' | 'completed' | anything else the admin panel adds. */
  status: string;
}

export interface CurriculumUnit {
  id: string;
  title: string;
  topics: CurriculumTopic[];
}

type CurriculumWire = { units?: unknown } | unknown[] | null | undefined;

const text = (value: unknown): string => (typeof value === 'string' ? value : value == null ? '' : String(value));

/** Tolerant reader: `{ units: [...] }` or a bare array; ids become strings; missing topics become []. */
export function toCurriculumUnits(wire: CurriculumWire): CurriculumUnit[] {
  const list: unknown = Array.isArray(wire) ? wire : wire?.units;
  const raw: unknown[] = Array.isArray(list) ? list : [];
  return raw.flatMap((unit): CurriculumUnit[] => {
    if (typeof unit !== 'object' || unit === null) return [];
    const u = unit as { id?: unknown; title?: unknown; topics?: unknown };
    const topics = Array.isArray(u.topics) ? u.topics : [];
    return [
      {
        id: text(u.id),
        title: text(u.title),
        topics: topics.flatMap((topic): CurriculumTopic[] => {
          if (typeof topic !== 'object' || topic === null) return [];
          const tp = topic as { id?: unknown; title?: unknown; status?: unknown };
          return [{ id: text(tp.id), title: text(tp.title), status: text(tp.status) || 'not_started' }];
        }),
      },
    ];
  });
}


/**
 * Syllabus service — REAL InstiFlow backend contract:
 * - GET /api/syllabus                    -> SyllabusUnit[] (institution-scoped)
 * - GET /api/syllabus?subject=&class=&academic_year=  -> filtered units
 *
 * The backend exposes reads to any authenticated role; only writes
 * (create/update/delete/chapters) are admin-gated. Units nest their chapters.
 *
 * `GET /api/syllabus/curriculum` serves the admin Subject Master store in the
 * same shape and is the primary source; legacy `/syllabus` is merged in for
 * older units. A 404 from either source is treated as empty, not an error.
 */
export function createSyllabusService(client: ApiClient) {
  return {
    async list(filters?: { subject?: string; className?: string; academicYear?: string }): Promise<SyllabusUnit[]> {
      const query = {
        subject: filters?.subject,
        class: filters?.className,
        academic_year: filters?.academicYear,
      };
      const read = async (path: string): Promise<SyllabusUnit[]> => {
        try {
          return (await client.get<SyllabusUnit[]>(path, query)) ?? [];
        } catch (error) {
          if ((error as { status?: number })?.status === 404) return [];
          throw error;
        }
      };
      const [curriculum, legacy] = await Promise.all([
        read('/syllabus/curriculum'),
        read('/syllabus'),
      ]);
      const seen = new Set<string>();
      return [...curriculum, ...legacy].filter((unit) => {
        const key = [unit.subjectName ?? '', unit.className ?? '', unit.section ?? '', unit.title]
          .join('|').trim().toLowerCase();
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      });
    },

    /** GET /api/subjects/:subjectId/curriculum -> units with their topics and status. */
    async curriculum(subjectId: number): Promise<CurriculumUnit[]> {
      return toCurriculumUnits(await client.get<CurriculumWire>(`/subjects/${encodeSegment(subjectId)}/curriculum`));
    },

    /** PATCH /api/subjects/topics/:topicId { status: 'completed' } (teachers: only for their own subjects). */
    async completeTopic(topicId: string): Promise<void> {
      await client.patch<unknown>(`/subjects/topics/${encodeSegment(topicId)}`, { status: 'completed' });
    },

    /** POST /api/subjects/:subjectId/units — teacher adds a unit to own subject. */
    async addUnit(subjectId: number, title: string): Promise<void> {
      await client.post<unknown>(`/subjects/${encodeSegment(subjectId)}/units`, { title });
    },

    /** POST /api/subjects/units/:unitId/topics — teacher adds a topic to own subject's unit. */
    async addTopic(unitId: string, title: string): Promise<void> {
      await client.post<unknown>(`/subjects/units/${encodeSegment(unitId)}/topics`, { title });
    },

    /** PUT /api/subjects/units/:unitId { title } — rename own subject's unit. */
    async renameUnit(unitId: string, title: string): Promise<void> {
      await client.put<unknown>(`/subjects/units/${encodeSegment(unitId)}`, { title });
    },

    /** POST /api/subjects/units/:unitId/topics/bulk — paste topics into own unit. */
    async pasteTopics(unitId: string, titles: string[]): Promise<{ added: number; skipped: number }> {
      const data = await client.post<{ added: number; skipped: number }>(
        `/subjects/units/${encodeSegment(unitId)}/topics/bulk`,
        { titles }
      );
      return data ?? { added: 0, skipped: titles.length };
    },

    /** POST /api/subjects/:subjectId/curriculum/copy — merge copy from own other subject. */
    async copySyllabus(subjectId: number, fromSubjectId: number): Promise<{ unitsAdded: number; topicsAdded: number; topicsSkipped: number }> {
      const data = await client.post<{ unitsAdded: number; topicsAdded: number; topicsSkipped: number }>(
        `/subjects/${encodeSegment(subjectId)}/curriculum/copy`,
        { fromSubjectId }
      );
      return data ?? { unitsAdded: 0, topicsAdded: 0, topicsSkipped: 0 };
    },

    /** PUT /api/subjects/topics/:topicId { title } — rename own subject's topic. */
    async renameTopic(topicId: string, title: string): Promise<void> {
      await client.put<unknown>(`/subjects/topics/${encodeSegment(topicId)}`, { title });
    },
  };
}

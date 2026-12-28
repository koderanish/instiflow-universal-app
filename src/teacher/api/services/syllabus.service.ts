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
  };
}

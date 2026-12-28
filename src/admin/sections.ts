import { fetchRows, pickNumber, pickText, type AdminRecord } from './api';

/**
 * Sections for a class, with fallbacks. Primary: /classes/:id/sections.
 * If that answers empty (stale cache, class_id stored on the section row
 * under another key, older backend), read the school section list and
 * filter by class id locally. A class with students in Section A/B must
 * never show "No sections found" in Admission.
 */
export async function fetchClassSections(
  classId: string,
  fetcher: typeof fetchRows = fetchRows,
): Promise<AdminRecord[]> {
  const direct = await fetcher(
    `/classes/${encodeURIComponent(classId)}/sections`,
    { limit: 100 },
    undefined,
    60_000,
  );
  const usable = direct.filter((row) => pickText(row, ['id', 'section_id']));
  if (usable.length > 0) return usable;

  const all = await fetcher('/sections', { class_id: classId, limit: 100 }, undefined, 60_000);
  return all.filter((row) => {
    if (!pickText(row, ['id', 'section_id'])) return false;
    const rowClass = pickNumber(row, ['class_id', 'classId']) ?? pickText(row, ['class_id', 'classId']);
    return rowClass === null || String(rowClass) === String(classId);
  });
}

/** Section id from either id shape. */
export function sectionIdOf(row: AdminRecord): string | null {
  return pickText(row, ['id', 'section_id']);
}

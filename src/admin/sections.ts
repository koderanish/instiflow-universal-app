import { fetchRows, pickNumber, pickText, type AdminRecord } from './api';

/**
 * Sections for a class in ONE call: read the school section list once
 * and filter by class id locally. Admission prefetches this on mount
 * (parallel with classes), so the first class tap is instant instead
 * of a cold sequential chain. Only if the list answers empty do we
 * try the nested class endpoint. Never name-match sections.
 */
export async function fetchAllSections(
  fetcher: typeof fetchRows = fetchRows,
): Promise<AdminRecord[]> {
  const all = await fetcher('/sections', { limit: 500 }, undefined, 60_000);
  return all.filter((row) => pickText(row, ['id', 'section_id']));
}

export function sectionsForClass(all: readonly AdminRecord[], classId: string): AdminRecord[] {
  return all.filter((row) => {
    const rowClass =
      pickNumber(row, ['class_id', 'classId']) ?? pickText(row, ['class_id', 'classId']);
    return rowClass !== null && String(rowClass) === String(classId);
  });
}

export async function fetchClassSections(
  classId: string,
  fetcher: typeof fetchRows = fetchRows,
): Promise<AdminRecord[]> {
  const mine = sectionsForClass(await fetchAllSections(fetcher), classId);
  if (mine.length > 0) return mine;
  const nested = await fetcher(
    `/classes/${encodeURIComponent(classId)}/sections`,
    undefined,
    undefined,
    60_000,
  );
  return nested.filter((row) => pickText(row, ['id', 'section_id']));
}

/** Section id from either id shape. */
export function sectionIdOf(row: AdminRecord): string | null {
  return pickText(row, ['id', 'section_id']);
}

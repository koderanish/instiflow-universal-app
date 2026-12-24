export const PAGE_SIZE = 50;

export interface PageQuery {
  limit: number;
  offset: number;
}

/** Items of all pages in order, each key once (the first copy wins). */
export function mergePages<T>(pages: readonly (readonly T[])[], getKey: (item: T) => string | number): T[] {
  const seen = new Set<string | number>();
  const merged: T[] = [];
  for (const page of pages) {
    for (const item of page) {
      const key = getKey(item);
      if (seen.has(key)) continue;
      seen.add(key);
      merged.push(item);
    }
  }
  return merged;
}

/**
 * Offset of the next page, or undefined when this was the last one.
 * Tolerates a backend that ignores `limit`/`offset`: a page that is not exactly
 * `pageSize` long (it returned everything, or the tail) or that adds nothing new
 * (the same rows again) ends the list.
 */
export function getNextOffset<T>(
  lastPage: readonly T[],
  allPages: readonly (readonly T[])[],
  getKey: (item: T) => string | number,
  pageSize: number = PAGE_SIZE,
): number | undefined {
  if (lastPage.length !== pageSize) return undefined;
  const before = mergePages(allPages.slice(0, -1), getKey).length;
  const after = mergePages(allPages, getKey).length;
  return after > before ? after : undefined;
}

import { resultsApi } from '@teacher/api/services';
import type { ResultRow } from '@teacher/api/services/results.service';
import { usePagedQuery } from '@teacher/lib/use-paged-query';

const resultKey = (row: ResultRow): string => row.id;

/** Result rows, 50 at a time. */
export function useInfiniteResults() {
  return usePagedQuery({
    queryKey: ['results', 'paged'],
    fetchPage: (page) => resultsApi.list(page),
    getKey: resultKey,
  });
}

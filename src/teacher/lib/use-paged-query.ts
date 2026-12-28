import { keepPreviousData, useInfiniteQuery, type QueryKey } from '@tanstack/react-query';
import { useMemo } from 'react';

import { getNextOffset, mergePages, PAGE_SIZE, type PageQuery } from './pagination';

interface PagedQueryOptions<T> {
  queryKey: QueryKey;
  fetchPage: (page: PageQuery) => Promise<T[] | null | undefined>;
  getKey: (item: T) => string | number;
  pageSize?: number;
  enabled?: boolean;
  /** Keep showing the previous list while a new key loads. Off for section rosters. */
  keepPrevious?: boolean;
}

/** Offset-paged list: `items` are all loaded pages merged, `fetchNextPage` loads more while `hasNextPage`. */
export function usePagedQuery<T>({ queryKey, fetchPage, getKey, pageSize = PAGE_SIZE, enabled = true, keepPrevious = true }: PagedQueryOptions<T>) {
  const query = useInfiniteQuery({
    queryKey,
    initialPageParam: 0,
    queryFn: async ({ pageParam }) => (await fetchPage({ limit: pageSize, offset: pageParam })) ?? [],
    getNextPageParam: (lastPage, allPages) => getNextOffset(lastPage, allPages, getKey, pageSize),
    placeholderData: keepPrevious ? keepPreviousData : undefined,
    enabled,
  });
  const pages = query.data?.pages;
  const items = useMemo(() => mergePages(pages ?? [], getKey), [pages, getKey]);
  return { ...query, items };
}

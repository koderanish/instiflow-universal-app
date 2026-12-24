import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { noticesApi } from '@teacher/api/services';
import { queryKeys } from '@teacher/constants/query-keys';
import { toNoticeBody, type NoticeDraft } from './compose';

export function useSendNotice() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (draft: NoticeDraft) => noticesApi.create(toNoticeBody(draft)),
    onSuccess: () => client.invalidateQueries({ queryKey: queryKeys.notices.all }),
  });
}

export function useParentGroups() {
  return useQuery({
    queryKey: ['notice-parent-groups'],
    queryFn: () => noticesApi.listGroups(),
    staleTime: 5 * 60 * 1000,
  });
}

export function useParentsSearch(search: string) {
  return useQuery({
    queryKey: ['notice-parents-search', search],
    queryFn: () => noticesApi.searchParents(search, 60),
    staleTime: 60_000,
    enabled: true, // always fetch on mount for initial list
  });
}

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { dutiesApi } from '@teacher/api/services';
import { queryKeys } from '@teacher/constants/query-keys';

/** The teacher's own assigned duties, newest first. */
export function useMyDuties() {
  return useQuery({
    queryKey: queryKeys.duties.all,
    queryFn: () => dutiesApi.myDuties(),
  });
}

export function useAcceptDuty() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => dutiesApi.acceptDuty(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.duties.all }),
  });
}

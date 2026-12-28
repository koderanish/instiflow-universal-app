import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { dutiesApi } from '@teacher/api/services';
import { queryKeys } from '@teacher/constants/query-keys';

/** The teacher's own assigned duties, newest first. */
export function useMyDuties(enabled = true) {
  return useQuery({
    queryKey: queryKeys.duties.all,
    queryFn: () => dutiesApi.myDuties(),
    enabled,
  });
}

/** The teacher's payroll-linked duty allowance wallet. */
export function useMyDutyWallet(enabled = true) {
  return useQuery({
    queryKey: ['duties', 'wallet'] as const,
    queryFn: () => dutiesApi.myWallet(),
    enabled,
  });
}

export function useAcceptDuty() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => dutiesApi.acceptDuty(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.duties.all });
      void queryClient.invalidateQueries({ queryKey: ['duties', 'wallet'] });
    },
  });
}

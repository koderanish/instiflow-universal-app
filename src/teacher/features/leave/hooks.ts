import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { leaveApi } from '@teacher/api/services';
import { queryKeys } from '@teacher/constants/query-keys';
import { useAuthStore } from '@teacher/stores/auth-store';
import { applyReview, type LeaveRequest } from './model';
import type { ApplyLeaveInput } from '@teacher/api/services/leave.service';

export function useLeaveRequests(enabled = true) {
  return useQuery({
    queryKey: queryKeys.leave.all,
    queryFn: () => leaveApi.list(),
    enabled,
  });
}

interface ReviewVariables {
  id: number;
  status: 'approved' | 'rejected';
  remark: string | null;
}

/** Moves the card to "Reviewed" at once and puts it back if the server says no. */
export function useReviewLeave() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ id, status, remark }: ReviewVariables) => leaveApi.review(id, { status, remark: remark ?? undefined }),
    onMutate: async ({ id, status, remark }) => {
      await client.cancelQueries({ queryKey: queryKeys.leave.all });
      const previous = client.getQueryData<LeaveRequest[]>(queryKeys.leave.all);
      if (previous) client.setQueryData<LeaveRequest[]>(queryKeys.leave.all, applyReview(previous, id, status, remark));
      return { previous };
    },
    onError: (_error, _variables, context) => {
      if (context?.previous) client.setQueryData(queryKeys.leave.all, context.previous);
    },
    onSettled: () => client.invalidateQueries({ queryKey: queryKeys.leave.all }),
  });
}


/** The teacher's own leave requests and their status. */
export function useMyLeaveRequests() {
  const user = useAuthStore((state) => state.user);
  const myIds = [user?.id, user?.employee?.id].filter(
    (id): id is number => typeof id === 'number',
  );
  return useQuery({
    queryKey: queryKeys.leave.mine,
    queryFn: () => leaveApi.listMine(myIds),
  });
}

export function useApplyLeave() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: ApplyLeaveInput) => leaveApi.apply(input),
    onSettled: () => client.invalidateQueries({ queryKey: queryKeys.leave.mine }),
  });
}

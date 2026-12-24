import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { leaveApi } from '@teacher/api/services';
import { queryKeys } from '@teacher/constants/query-keys';
import { applyReview, type LeaveRequest } from './model';

export function useLeaveRequests() {
  return useQuery({
    queryKey: queryKeys.leave.all,
    queryFn: () => leaveApi.list(),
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

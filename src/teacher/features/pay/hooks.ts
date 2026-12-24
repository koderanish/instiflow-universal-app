import { useQuery } from '@tanstack/react-query';

import { payApi } from '@teacher/api/services';
import { queryKeys } from '@teacher/constants/query-keys';

/** The teacher's own payslips, every status, newest first. */
export function useMyPay() {
  return useQuery({
    queryKey: queryKeys.pay.all,
    queryFn: () => payApi.mySlips(),
  });
}

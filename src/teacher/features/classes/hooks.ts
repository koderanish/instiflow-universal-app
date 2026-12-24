import { useQuery } from '@tanstack/react-query';

import { classesApi } from '@teacher/api/services';
import { queryKeys } from '@teacher/constants/query-keys';

export function useClassDetail(id: number) {
  return useQuery({
    queryKey: queryKeys.classes.detail(id),
    queryFn: () => classesApi.detail(id),
  });
}

export { useClasses } from '@teacher/features/dashboard/hooks';

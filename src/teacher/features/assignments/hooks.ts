import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { assignmentsApi } from '@teacher/api/services';
import type { AssignmentInput, GradeInput } from '@teacher/api/services/assignments.service';
import { queryKeys } from '@teacher/constants/query-keys';

export function useAssignments() {
  return useQuery({
    queryKey: queryKeys.assignments.all,
    queryFn: async () => (await assignmentsApi.list()) ?? [],
    retry: 1,
  });
}

export function useAssignment(id: number | string | undefined) {
  return useQuery({
    queryKey: queryKeys.assignments.detail(id ?? ''),
    queryFn: () => assignmentsApi.detail(id as number | string),
    enabled: id !== undefined && id !== '',
  });
}

export function useSubmissions(id: number | string | undefined) {
  return useQuery({
    queryKey: queryKeys.assignments.submissions(id ?? ''),
    queryFn: () => assignmentsApi.submissions(id as number | string),
    enabled: id !== undefined && id !== '',
  });
}

export function useSaveAssignment() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id?: number | string; input: AssignmentInput }) =>
      id ? assignmentsApi.update(id, input) : assignmentsApi.create(input),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.assignments.all }),
  });
}

export function useDeleteAssignment() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: number | string) => assignmentsApi.remove(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.assignments.all }),
  });
}

export function useGradeSubmission(assignmentId: number | string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ studentId, input }: { studentId: number | string; input: GradeInput }) =>
      assignmentsApi.grade(assignmentId, studentId, input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.assignments.submissions(assignmentId) });
      void queryClient.invalidateQueries({ queryKey: queryKeys.assignments.all });
    },
  });
}

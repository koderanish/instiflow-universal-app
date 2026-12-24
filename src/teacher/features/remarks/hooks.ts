import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { studentInsightsApi } from '@teacher/api/services';
import { queryKeys } from '@teacher/constants/query-keys';
import type { RemarkKind } from './model';

export const ATTENDANCE_SUMMARY_DAYS = 90;

export function useStudentRemarks(studentId: number) {
  return useQuery({
    queryKey: queryKeys.students.remarks(studentId),
    queryFn: () => studentInsightsApi.remarks(studentId),
    enabled: Number.isInteger(studentId),
  });
}

export function useAddRemark(studentId: number) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: { kind: RemarkKind; text: string }) => studentInsightsApi.addRemark(studentId, body),
    onSuccess: () => client.invalidateQueries({ queryKey: queryKeys.students.remarks(studentId) }),
  });
}

export function useDeleteRemark(studentId: number) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (remarkId: number) => studentInsightsApi.deleteRemark(studentId, remarkId),
    onSuccess: () => client.invalidateQueries({ queryKey: queryKeys.students.remarks(studentId) }),
  });
}

export function useStudentAttendanceSummary(studentId: number) {
  return useQuery({
    queryKey: queryKeys.students.attendanceSummary(studentId, ATTENDANCE_SUMMARY_DAYS),
    queryFn: () => studentInsightsApi.attendanceSummary(studentId, ATTENDANCE_SUMMARY_DAYS),
    enabled: Number.isInteger(studentId),
  });
}

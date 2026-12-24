import { useQuery } from '@tanstack/react-query';

import { classesApi, examsApi, noticesApi } from '@teacher/api/services';
import { queryKeys } from '@teacher/constants/query-keys';
import { usePagedQuery } from '@teacher/lib/use-paged-query';
import type { Notice } from '@teacher/types/models';

/** The teacher's own classes (teacher-scoped endpoint, institution-wide list until it is deployed). */
export function useClasses() {
  return useQuery({
    queryKey: queryKeys.classes.all,
    queryFn: async () => (await classesApi.list()) ?? [],
  });
}

/** Exams for the institution (readable by teachers on the backend). */
export function useExams() {
  return useQuery({
    queryKey: queryKeys.exams.all,
    queryFn: async () => (await examsApi.list()) ?? [],
  });
}

/** Recent notices, used by the dashboard and the notifications screen. */
export function useNotices(limit?: number) {
  return useQuery({
    queryKey: queryKeys.notices.all,
    queryFn: async () => (await noticesApi.list()) ?? [],
    select: (notices) => (limit !== undefined ? notices.slice(0, limit) : notices),
  });
}

const noticeKey = (notice: Notice): number => notice.id;

/** Notices, 50 at a time, for screens that list all of them. */
export function useInfiniteNotices() {
  return usePagedQuery({
    queryKey: [...queryKeys.notices.all, 'paged'],
    fetchPage: (page) => noticesApi.list(page),
    getKey: noticeKey,
  });
}

/** One exam's subject schedule (date, subject, class, time). */
export function useExamSchedule(examId: number) {
  return useQuery({
    queryKey: queryKeys.exams.schedule(examId),
    queryFn: () => examsApi.schedule(examId),
    enabled: Number.isInteger(examId),
  });
}

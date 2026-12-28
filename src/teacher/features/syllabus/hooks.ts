import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { syllabusApi } from '@teacher/api/services';
import { queryKeys } from '@teacher/constants/query-keys';

/** All syllabus units for the teacher's institution, with chapters nested. */
export function useSyllabus(filters?: { subject?: string; className?: string }) {
  return useQuery({
    queryKey: filters
      ? queryKeys.syllabus.filtered(filters)
      : queryKeys.syllabus.all,
    queryFn: async () => (await syllabusApi.list(filters)) ?? [],
  });
}
/** Add/rename units and topics of own assigned subject; refreshes the syllabus. */
export function useSyllabusWrite() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input:
      | { kind: 'addUnit'; subjectId: number; title: string }
      | { kind: 'addTopic'; unitId: string; title: string }
      | { kind: 'renameUnit'; unitId: string; title: string }
      | { kind: 'renameTopic'; topicId: string; title: string }
      | { kind: 'pasteTopics'; unitId: string; titles: string[] }
      | { kind: 'copySyllabus'; subjectId: number; fromSubjectId: number }) => {
      if (input.kind === 'addUnit') return syllabusApi.addUnit(input.subjectId, input.title);
      if (input.kind === 'addTopic') return syllabusApi.addTopic(input.unitId, input.title);
      if (input.kind === 'renameUnit') return syllabusApi.renameUnit(input.unitId, input.title);
      if (input.kind === 'pasteTopics') return syllabusApi.pasteTopics(input.unitId, input.titles);
      if (input.kind === 'copySyllabus') return syllabusApi.copySyllabus(input.subjectId, input.fromSubjectId);
      return syllabusApi.renameTopic(input.topicId, input.title);
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: queryKeys.syllabus.all }),
  });
}

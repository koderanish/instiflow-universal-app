import { useRouter } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { CollapsingScreen } from '@teacher/components/collapsing-screen';
import { Badge } from '@teacher/components/ui/badge';
import { BackButton } from '@teacher/components/ui/app-header';
import { Card } from '@teacher/components/ui/card';
import { EmptyState } from '@teacher/components/ui/empty-state';
import { ErrorState } from '@teacher/components/ui/error-state';
import { ListItem } from '@teacher/components/ui/list-item';
import { SkeletonListItem } from '@teacher/components/ui/skeleton';
import { useExams } from '@teacher/features/dashboard/hooks';
import { useT, type TFunction } from '@teacher/i18n';
import { Reveal } from '@teacher/motion/reveal';
import { formatShortDate, humanizeCode } from '@teacher/utils/format';
import type { Exam } from '@teacher/types/models';

const examSubtitle = (exam: Exam, t: TFunction): string => {
  const start = formatShortDate(exam.start_date);
  const end = formatShortDate(exam.end_date);
  return [start ?? t('exams.dateNotSet'), end ? t('exams.until', { date: end }) : null].filter(Boolean).join(' ');
};

/** Tests & Exams — real data from GET /api/exams (teacher-readable). Tap an exam for its schedule and marks entry. */
export default function ExamsScreen() {
  const router = useRouter();
  const t = useT();
  const examsQuery = useExams();
  const exams = examsQuery.data ?? [];

  return (
    <CollapsingScreen
      title={t('exams.title')}
      subtitle={t('exams.subtitle')}
      leading={<BackButton onBack={() => (router.canGoBack() ? router.back() : router.replace('/teacher/(app)/(tabs)'))} />}
      refreshing={examsQuery.isRefetching}
      onRefresh={() => void examsQuery.refetch()}
    >
      {exams.length > 0 ? (
        <View style={styles.list}>
          {exams.map((exam, index) => (
            <ListItem
              key={exam.id}
              index={index}
              title={exam.name}
              subtitle={examSubtitle(exam, t)}
              right={exam.status ? <Badge label={humanizeCode(exam.status)} /> : null}
              onPress={() => router.push(`/teacher/(app)/exams/${exam.id}`)}
            />
          ))}
        </View>
      ) : examsQuery.isPending ? (
        <Card>
          <SkeletonListItem />
          <SkeletonListItem />
          <SkeletonListItem />
        </Card>
      ) : examsQuery.isError ? (
        <Card>
          <ErrorState error={examsQuery.error} onRetry={() => void examsQuery.refetch()} />
        </Card>
      ) : (
        <Reveal index={0}>
          <Card>
            <EmptyState icon="clipboard-outline" title={t('exams.emptyTitle')} message={t('exams.emptyMessage')} />
          </Card>
        </Reveal>
      )}
    </CollapsingScreen>
  );
}

const styles = StyleSheet.create({
  list: { gap: 10 },
});

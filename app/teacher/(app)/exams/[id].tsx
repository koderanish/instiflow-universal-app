import { useLocalSearchParams, useRouter } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { CollapsingScreen } from '@teacher/components/collapsing-screen';
import { BackButton, Button, Card, EmptyState, ErrorState, SkeletonList, Text } from '@teacher/components/ui';
import { useExamSchedule, useExams } from '@teacher/features/dashboard/hooks';
import { formatTimeRange, groupByDay, type ExamSlot } from '@teacher/features/exams/schedule';
import { useLocale, useT } from '@teacher/i18n';
import { Reveal } from '@teacher/motion/reveal';
import { spacing, useStyles, type Theme } from '@teacher/theme';
import { formatDayLabel } from '@teacher/utils/day-label';
import { formatShortDate } from '@teacher/utils/format';

/** One exam: its subject schedule, with the marks-entry action as the single primary button. */
export default function ExamDetailScreen() {
  const router = useRouter();
  const t = useT();
  const locale = useLocale();
  const styles = useStyles(createStyles);
  const params = useLocalSearchParams<{ id: string }>();
  const examId = Number(params.id);
  const validId = Number.isInteger(examId);

  const examsQuery = useExams();
  const scheduleQuery = useExamSchedule(examId);
  const exam = examsQuery.data?.find((item) => item.id === examId);
  const days = groupByDay(scheduleQuery.data ?? []);
  const start = formatShortDate(exam?.start_date);
  const back = <BackButton onBack={() => (router.canGoBack() ? router.back() : router.replace('/teacher/(app)/(tabs)'))} />;

  if (!validId) {
    return (
      <CollapsingScreen title={t('examschedule.title')} leading={back}>
        <Card>
          <Text variant="caption" style={styles.centered}>
            {t('examschedule.invalid')}
          </Text>
        </Card>
      </CollapsingScreen>
    );
  }

  return (
    <CollapsingScreen
      title={exam?.name ?? t('examschedule.title')}
      subtitle={start ?? undefined}
      leading={back}
      refreshing={scheduleQuery.isRefetching}
      onRefresh={() => void scheduleQuery.refetch()}
    >
      <Reveal index={0}>
        <Button
          label={t('examschedule.openMarks')}
          icon="ribbon"
          fullWidth
          onPress={() => router.push({ pathname: '/teacher/(app)/marks', params: { examId: String(examId) } })}
        />
      </Reveal>

      <Text variant="title" style={styles.sectionTitle}>
        {t('examschedule.scheduleTitle')}
      </Text>

      {scheduleQuery.isPending ? (
        <SkeletonList count={3} label={t('examschedule.loading')} />
      ) : scheduleQuery.isError ? (
        <Card>
          <ErrorState error={scheduleQuery.error} onRetry={() => void scheduleQuery.refetch()} />
        </Card>
      ) : days.length === 0 ? (
        <Card>
          <EmptyState icon="calendar-outline" title={t('examschedule.emptyTitle')} message={t('examschedule.emptyMessage')} />
        </Card>
      ) : (
        days.map((day, dayIndex) => (
          <Reveal key={day.date ?? 'undated'} index={dayIndex + 1} style={styles.day}>
            <Text variant="caption" style={styles.dayLabel}>
              {day.date ? formatDayLabel(day.date, locale) : t('examschedule.noDate')}
            </Text>
            <Card>
              {day.slots.map((slot, slotIndex) => (
                <SlotRow key={slot.id} slot={slot} divider={slotIndex > 0} />
              ))}
            </Card>
          </Reveal>
        ))
      )}
    </CollapsingScreen>
  );
}

function SlotRow({ slot, divider }: { slot: ExamSlot; divider: boolean }) {
  const styles = useStyles(createStyles);
  const details = [slot.className, formatTimeRange(slot), slot.venue].filter(Boolean).join(' · ');
  return (
    <View style={[styles.slot, divider ? styles.slotDivider : null]}>
      <Text variant="label">{slot.subject}</Text>
      {details ? <Text variant="caption">{details}</Text> : null}
    </View>
  );
}

const createStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    centered: { textAlign: 'center' },
    sectionTitle: { fontSize: 18, marginTop: spacing.xl, marginBottom: spacing.md },
    day: { marginBottom: spacing.lg, gap: spacing.sm },
    dayLabel: { textTransform: 'uppercase', letterSpacing: 0.6 },
    slot: { gap: 2, paddingVertical: spacing.md },
    slotDivider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.divider },
  });

import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { CollapsingScreen } from '@teacher/components/collapsing-screen';
import { BackButton, Card, ChoiceChip, EmptyState, ErrorState, ListItem, SkeletonList, Text } from '@teacher/components/ui';
import { monthOf, sameMonth, shiftMonth, type HistoryDay, type MonthRef } from '@teacher/features/attendance/history';
import { useAttendanceHistory } from '@teacher/features/attendance/history-hooks';
import { recallClass, recallSection } from '@teacher/features/attendance/saved';
import { attendanceTargets, pickAttendanceTarget } from '@teacher/features/classes/roles';
import { useClasses } from '@teacher/features/dashboard/hooks';
import { useLocale, useT, monthName, type TFunction } from '@teacher/i18n';
import { PressableScale } from '@teacher/motion/pressable-scale';
import { spacing, useStyles, useTheme } from '@teacher/theme';
import { formatDayLabel } from '@teacher/utils/day-label';

const positiveInt = (raw: string | undefined): number | null => {
  const n = Number(raw);
  return Number.isInteger(n) && n > 0 ? n : null;
};

const summaryText = (day: HistoryDay, t: TFunction): string =>
  [t('atthistory.present', { count: day.present }), day.absent > 0 ? t('atthistory.absent', { count: day.absent }) : null, day.late > 0 ? t('atthistory.late', { count: day.late }) : null]
    .filter(Boolean)
    .join(' · ');

/** Attendance history: pick a class and a month, see each day's counts, tap a day to open it. */
export default function AttendanceHistoryScreen() {
  const router = useRouter();
  const t = useT();
  const locale = useLocale();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const params = useLocalSearchParams<{ classId?: string; sectionId?: string }>();
  const classesQuery = useClasses();
  // Attendance belongs to the class teacher and is per section.
  const targets = useMemo(() => attendanceTargets(classesQuery.data ?? []), [classesQuery.data]);

  const thisMonth = useMemo(() => monthOf(new Date()), []);
  const [month, setMonth] = useState<MonthRef>(thisMonth);
  const linkedClassId = positiveInt(params.classId);
  const [picked, setPicked] = useState<{ classId: number | null; sectionId: number | null; strict: boolean }>(() =>
    linkedClassId !== null
      ? { classId: linkedClassId, sectionId: positiveInt(params.sectionId), strict: true }
      : { classId: recallClass(), sectionId: recallSection(), strict: false },
  );

  const target = useMemo(() => pickAttendanceTarget(targets, picked, picked.strict), [targets, picked]);
  const classId = target?.classId ?? null;
  const sectionId = target?.sectionId ?? null;
  const query = useAttendanceHistory(classId, month, sectionId);
  const atLatest = sameMonth(month, thisMonth);
  const days = query.data ?? [];

  return (
    <CollapsingScreen
      title={t('atthistory.title')}
      leading={<BackButton onBack={() => (router.canGoBack() ? router.back() : router.replace('/teacher/(app)/(tabs)'))} />}
      refreshing={query.isRefetching}
      onRefresh={() => void query.refetch()}
    >
      {targets.length > 1 ? (
        <View style={styles.chips} accessibilityRole="radiogroup" accessibilityLabel={t('atthistory.classLabel')}>
          {targets.map((tg) => (
            <ChoiceChip
              key={`${tg.classId}-${tg.sectionId ?? 0}`}
              label={tg.label}
              selected={tg.classId === classId && tg.sectionId === sectionId}
              onPress={() => setPicked({ classId: tg.classId, sectionId: tg.sectionId, strict: false })}
            />
          ))}
        </View>
      ) : null}

      <View style={styles.monthBar}>
        <PressableScale accessibilityRole="button" accessibilityLabel={t('atthistory.prevMonth')} hitSlop={8} style={styles.arrow} onPress={() => setMonth((m) => shiftMonth(m, -1))}>
          <Ionicons name="chevron-back" size={22} color={colors.ink} />
        </PressableScale>
        <Text variant="title" style={styles.monthLabel} accessibilityRole="header">
          {`${monthName(locale, month.month)} ${month.year}`}
        </Text>
        <PressableScale
          accessibilityRole="button"
          accessibilityLabel={t('atthistory.nextMonth')}
          accessibilityState={{ disabled: atLatest }}
          disabled={atLatest}
          hitSlop={8}
          style={[styles.arrow, atLatest && styles.arrowDisabled]}
          onPress={() => setMonth((m) => shiftMonth(m, 1))}
        >
          <Ionicons name="chevron-forward" size={22} color={colors.ink} />
        </PressableScale>
      </View>

      {classId === null ? (
        classesQuery.isPending ? (
          <SkeletonList count={4} label={t('atthistory.loading')} />
        ) : classesQuery.isError ? (
          <Card>
            <ErrorState error={classesQuery.error} onRetry={() => void classesQuery.refetch()} />
          </Card>
        ) : (
          <Card>
            <EmptyState icon="people-outline" title={t('attendance.classTeacherOnlyTitle')} message={t('attendance.classTeacherOnlyBody')} />
          </Card>
        )
      ) : query.isPending ? (
        <SkeletonList count={5} label={t('atthistory.loading')} />
      ) : query.isError ? (
        <Card>
          <ErrorState error={query.error} onRetry={() => void query.refetch()} />
        </Card>
      ) : days.length === 0 ? (
        <Card>
          <EmptyState icon="calendar-outline" title={t('atthistory.emptyTitle')} message={t('atthistory.emptyMessage')} />
        </Card>
      ) : (
        <View style={styles.list}>
          {days.map((day, index) => (
            <ListItem
              key={day.date}
              index={index}
              title={formatDayLabel(day.date, locale)}
              subtitle={summaryText(day, t)}
              onPress={() => router.push({ pathname: '/teacher/(app)/attendance', params: { classId: String(classId), ...(sectionId !== null ? { sectionId: String(sectionId) } : {}), date: day.date } })}
            />
          ))}
        </View>
      )}
    </CollapsingScreen>
  );
}

const createStyles = () =>
  StyleSheet.create({
    chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginBottom: spacing.lg },
    monthBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: spacing.lg },
    monthLabel: { fontSize: 18 },
    arrow: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
    arrowDisabled: { opacity: 0.35 },
    list: { gap: 10 },
  });

import { useQuery } from '@tanstack/react-query';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { LinearTransition } from 'react-native-reanimated';

import { CollapsingScreen } from '@teacher/components/collapsing-screen';
import { BackButton, Badge, Card, EmptyState, ErrorState, ListItem, SkeletonList, Text } from '@teacher/components/ui';
import { resultsApi, studentsApi } from '@teacher/api/services';
import { useClasses } from '@teacher/features/dashboard/hooks';
import { StudentAttendanceCard } from '@teacher/features/students/attendance-card';
import { formatShortDate, humanizeCode } from '@teacher/utils/format';
import { RemarksSection } from '@teacher/features/students/remarks-section';
import { useT } from '@teacher/i18n';
import { enterRise, layoutTransition } from '@teacher/motion/presets';
import { fonts, spacing, useStyles, type Theme } from '@teacher/theme';
import type { StudentRecord } from '@teacher/api/services/students.service';

const RECENT_COUNT = 5;

const toneForPercentage = (value: number): 'success' | 'warning' | 'danger' => (value >= 60 ? 'success' : value >= 40 ? 'warning' : 'danger');

/** Student profile: who they are, how they are doing (marks), and a few facts. */
export default function StudentProfileScreen() {
  const router = useRouter();
  const t = useT();
  const styles = useStyles(createStyles);
  const params = useLocalSearchParams<{ id: string }>();
  const studentId = Number(params.id);
  const [student, setStudent] = useState<StudentRecord | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [loading, setLoading] = useState(true);

  const resultsQuery = useQuery({
    queryKey: ['results'],
    queryFn: async () => (await resultsApi.list()) ?? [],
  });

  const load = useCallback(async () => {
    if (!Number.isInteger(studentId) || studentId <= 0) {
      setError(new Error('Invalid student id'));
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const data = await studentsApi.detail(studentId);
      setStudent(data ?? null);
    } catch (e) {
      setError(e);
    } finally {
      setLoading(false);
    }
  }, [studentId]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const results = resultsQuery.data;
  const marks = useMemo(() => (results ?? []).filter((r) => Number(r.studentId) === studentId && r.percentage !== null), [results, studentId]);
  const average = useMemo(() => (marks.length === 0 ? null : Math.round(marks.reduce((sum, r) => sum + Number(r.percentage), 0) / marks.length)), [marks]);

  const myClasses = useClasses().data ?? [];
  const className =
    student?.class_id !== null && student?.class_id !== undefined
      ? (myClasses.find((c) => c.id === student.class_id)?.name ?? null)
      : null;
  const meta = student ? [className, student.admission_no].filter(Boolean).join(' · ') : '';

  return (
    <CollapsingScreen title={student?.full_name ?? t('students.profile.title')} leading={<BackButton onBack={() => (router.canGoBack() ? router.back() : router.replace('/teacher/(app)/(tabs)'))} />}>
      {loading && !student ? (
        <SkeletonList count={3} label={t('students.profile.loading')} />
      ) : error ? (
        <Card>
          <ErrorState error={error} onRetry={() => void load()} />
        </Card>
      ) : student ? (
        <>
          <Animated.View entering={enterRise(0)} style={styles.hero}>
            <View style={styles.heroTexts}>
              <Text variant="title" numberOfLines={2}>
                {student.full_name}
              </Text>
              {meta ? <Text variant="caption">{meta}</Text> : null}
            </View>
          </Animated.View>

          <Animated.View entering={enterRise(1)}>
            <StudentAttendanceCard studentId={studentId} />
          </Animated.View>

          <Animated.View entering={enterRise(2)} layout={layoutTransition}>
            <Text variant="title" style={styles.sectionTitle}>
              {t('students.profile.recentMarks')}
            </Text>
            {resultsQuery.isPending ? (
              <SkeletonList count={2} />
            ) : resultsQuery.isError ? (
              <Card>
                <ErrorState error={resultsQuery.error} onRetry={() => void resultsQuery.refetch()} />
              </Card>
            ) : marks.length === 0 ? (
              <Text variant="caption">{t('students.profile.noMarks')}</Text>
            ) : (
              <>
                <Card style={styles.averageCard}>
                  <Text tabular style={styles.averageNumber}>
                    {average}%
                  </Text>
                  <Text variant="caption">{t('students.profile.average')}</Text>
                </Card>
                {marks.slice(0, RECENT_COUNT).map((r) => (
                  <ListItem
                    key={r.id}
                    title={r.exam}
                    subtitle={r.totalMarks !== null && r.maxTotal !== null ? `${r.totalMarks} / ${r.maxTotal}` : null}
                    right={<Badge label={`${Math.round(Number(r.percentage))}%`} tone={toneForPercentage(Number(r.percentage))} />}
                  />
                ))}
              </>
            )}
          </Animated.View>

          <Animated.View entering={enterRise(3)}>
            <RemarksSection studentId={studentId} />
          </Animated.View>

          <Animated.View entering={enterRise(4)}>
            <Card style={styles.infoCard}>
              <InfoRow label={t('students.profile.admissionNo')} value={student.admission_no ?? '—'} />
              <InfoRow label={t('students.profile.gender')} value={humanizeCode(student.gender) || '—'} />
              <InfoRow label={t('students.profile.dob')} value={formatShortDate(student.dob) ?? '—'} />
              <InfoRow label={t('students.profile.status')} value={humanizeCode(student.status) || '—'} last />
            </Card>
          </Animated.View>
        </>
      ) : (
        <Card>
          <EmptyState icon="person-outline" title={t('students.profile.title')} message={t('errors.notFoundBody')} actionLabel={t('common.tryAgain')} onAction={() => void load()} />
        </Card>
      )}
    </CollapsingScreen>
  );
}

function InfoRow({ label, value, last = false }: { label: string; value: string; last?: boolean }) {
  const styles = useStyles(createStyles);
  return (
    <View style={[styles.infoRow, last && styles.infoRowLast]}>
      <Text variant="caption">{label}</Text>
      <Text variant="label" numberOfLines={2} style={styles.infoValue}>{value}</Text>
    </View>
  );
}

const createStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    hero: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg },
    heroTexts: { flex: 1, gap: 2 },
    sectionTitle: { fontSize: 18, marginBottom: spacing.md },
    averageCard: { flexDirection: 'row', alignItems: 'baseline', gap: spacing.sm, marginBottom: spacing.md, paddingVertical: spacing.lg },
    averageNumber: { ...fonts.bold, fontSize: 32, color: colors.ink },
    infoCard: { paddingVertical: 0 },
    infoRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: spacing.md,
      paddingVertical: spacing.md + 2,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colors.divider,
    },
    infoRowLast: { borderBottomWidth: 0 },
    infoValue: { flexShrink: 1, textAlign: 'right' },
  });

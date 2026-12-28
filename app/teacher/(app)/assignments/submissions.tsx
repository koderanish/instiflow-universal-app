import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, StyleSheet, View } from 'react-native';

import { useSubmitLock } from '@shared/hooks/use-submit-lock';
import { CollapsingScreen } from '@teacher/components/collapsing-screen';
import { FieldInput } from '@teacher/components/form/field-input';
import { BackButton } from '@teacher/components/ui/app-header';
import { Button } from '@teacher/components/ui/button';
import { Card } from '@teacher/components/ui/card';
import { ChoiceChip } from '@teacher/components/ui/choice-chip';
import { EmptyState } from '@teacher/components/ui/empty-state';
import { ErrorState } from '@teacher/components/ui/error-state';
import { LoadingState } from '@teacher/components/ui/loading-state';
import { Text } from '@teacher/components/ui/text';
import { completionPercent, formatSubmittedDay, isDone, partition } from '@teacher/features/assignments/completion';
import { useGradeSubmission, useSubmissions } from '@teacher/features/assignments/hooks';
import { useLocale, useT } from '@teacher/i18n';
import { PressableScale } from '@teacher/motion/pressable-scale';
import { Reveal } from '@teacher/motion/reveal';
import { fonts, radius, spacing, useStyles, useTheme, type Theme } from '@teacher/theme';
import type { SubmissionRow, SubmissionStatus } from '@teacher/types/models';

type Filter = 'all' | 'done' | 'pending';

/**
 * Homework completion — attendance-style quick ticking. The checkbox flips
 * Done / Not complete with one tap (no confirmation); the row opens the
 * untouched marks + feedback panel. Done = submitted, late or graded.
 */
export default function SubmissionsScreen() {
  const router = useRouter();
  const t = useT();
  const locale = useLocale();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const params = useLocalSearchParams<{ id?: string }>();
  const id = typeof params.id === 'string' ? params.id : undefined;
  const query = useSubmissions(id);
  const grade = useGradeSubmission(id ?? '');
  const [filter, setFilter] = useState<Filter>('all');
  const [openId, setOpenId] = useState<string | null>(null);
  const [marks, setMarks] = useState('');
  const [feedback, setFeedback] = useState('');
  const [marksError, setMarksError] = useState<string | null>(null);
  const submitLock = useSubmitLock();
  const [refreshing, setRefreshing] = useState(false);

  const maxMarks = query.data?.assignment.max_marks ?? null;
  const all = useMemo(() => query.data?.submissions ?? [], [query.data]);
  const { done, pending } = useMemo(() => partition(all), [all]);
  const percentage = completionPercent(done.length, all.length);
  const rows = filter === 'done' ? done : filter === 'pending' ? pending : all;
  const busyId = grade.isPending && grade.variables ? String(grade.variables.studentId) : null;

  const onRefresh = async () => {
    setRefreshing(true);
    try {
      await Promise.allSettled([query.refetch()]);
    } finally {
      setRefreshing(false);
    }
  };

  const openRow = (row: SubmissionRow) => {
    const key = String(row.student_id);
    if (openId === key) return setOpenId(null);
    setOpenId(key);
    setMarks(row.marks === null ? '' : String(Number(row.marks)));
    setFeedback(row.feedback ?? '');
    setMarksError(null);
  };

  const toggle = (row: SubmissionRow) => {
    if (grade.isPending || !submitLock.acquire()) return;
    grade.mutate(
      { studentId: row.student_id, input: { status: isDone(row.status) ? 'pending' : 'submitted' } },
      {
        onError: () => Alert.alert(t('assignments.sub.saveFailed'), t('assignments.sub.saveFailedMessage')),
        onSettled: () => {
          submitLock.release();
        },
      },
    );
  };

  const save = (row: SubmissionRow, input: { marks?: number | null; feedback?: string | null; status?: SubmissionStatus }) => {
    if (grade.isPending || !submitLock.acquire()) return;
    grade.mutate(
      { studentId: row.student_id, input },
      {
        onSuccess: () => setOpenId(null),
        onError: () => Alert.alert(t('assignments.sub.saveFailed'), t('assignments.sub.saveFailedMessage')),
        onSettled: () => {
          submitLock.release();
        },
      },
    );
  };

  const saveGrade = (row: SubmissionRow) => {
    if (grade.isPending) return;
    const trimmed = marks.trim();
    const value = trimmed === '' ? null : Number(trimmed);
    const upperLimit = maxMarks !== null && Number.isFinite(Number(maxMarks)) ? Number(maxMarks) : null;
    if (value !== null && (!Number.isFinite(value) || value < 0 || (upperLimit !== null && value > upperLimit))) {
      setMarksError(t('assignments.sub.marksInvalid'));
      return;
    }
    setMarksError(null);
    save(row, { marks: value, feedback: feedback.trim() || null });
  };

  const emptyCopy =
    filter === 'done'
      ? { title: t('assignments.sub.emptyDone'), message: t('assignments.sub.emptyDoneMessage') }
      : filter === 'pending'
        ? { title: t('assignments.sub.emptyPending'), message: t('assignments.sub.emptyPendingMessage') }
        : { title: t('assignments.sub.emptyAll'), message: t('assignments.sub.emptyAllMessage') };

  const assignment = query.data?.assignment;
  const context =
    assignment && (assignment.subject_name || assignment.class_name)
      ? [assignment.subject_name, assignment.class_name].filter(Boolean).join(' · ')
      : null;

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={[styles.flex, { backgroundColor: colors.bg }]}>
      <CollapsingScreen
        title={t('assignments.sub.title')}
        subtitle={query.data?.assignment.title}
        leading={<BackButton onBack={() => (router.canGoBack() ? router.back() : router.replace('/teacher/(app)/(tabs)'))} />}
        refreshing={refreshing}
        onRefresh={() => void onRefresh()}
      >
        {query.data ? (
          <Reveal index={0}>
            <Card>
              {context ? <Text variant="caption">{context}</Text> : null}
              <View style={styles.progressHead}>
                <Text variant="label" numberOfLines={1}>
                  {t('assignments.sub.summary', { done: done.length, pending: pending.length })}
                </Text>
                <Text variant="label" tabular>
                  {percentage}%
                </Text>
              </View>
              <View accessible accessibilityRole="progressbar" style={styles.progressTrack}>
                <View style={[styles.progressFill, { width: `${percentage}%` }]} />
              </View>
              <Text variant="caption" tabular>
                {t('assignments.sub.ofStudents', { done: done.length, total: all.length })}
              </Text>
            </Card>
          </Reveal>
        ) : null}

        {!(query.isError && !query.data) ? (
          <Reveal index={1} style={styles.chips}>
            <ChoiceChip
              label={`${t('assignments.sub.filter.all')} ${all.length}`}
              selected={filter === 'all'}
              onPress={() => setFilter('all')}
            />
            <ChoiceChip
              label={`${t('assignments.sub.filter.done')} ${done.length}`}
              selected={filter === 'done'}
              onPress={() => setFilter('done')}
            />
            <ChoiceChip
              label={`${t('assignments.sub.filter.notComplete')} ${pending.length}`}
              selected={filter === 'pending'}
              onPress={() => setFilter('pending')}
            />
          </Reveal>
        ) : null}

        {query.isPending ? (
          <LoadingState />
        ) : query.isError && query.data === undefined ? (
          <ErrorState error={query.error} onRetry={() => void onRefresh()} />
        ) : rows.length === 0 ? (
          <EmptyState icon="document-text-outline" title={emptyCopy.title} message={emptyCopy.message} />
        ) : (
          <View style={styles.list}>
            {rows.map((row, index) => {
              const key = String(row.student_id);
              const isOpen = openId === key;
              const checked = isDone(row.status);
              const busy = busyId === key;
              const submittedDay = formatSubmittedDay(row.submitted_at, locale);
              return (
                <Reveal key={key} index={index + 1} style={styles.rowWrap}>
                  <View style={styles.studentCard}>
                    <PressableScale
                      onPress={() => toggle(row)}
                      disabled={busy}
                      accessibilityRole="checkbox"
                      accessibilityState={{ checked }}
                      accessibilityLabel={
                        checked
                          ? t('assignments.sub.markNotComplete', { name: row.full_name })
                          : t('assignments.sub.markDone', { name: row.full_name })
                      }
                      hitSlop={8}
                      style={styles.checkHit}
                    >
                      <View style={[styles.checkbox, checked && styles.checkboxDone]}>
                        {checked ? <Ionicons name="checkmark" size={16} color={colors.onAccent} /> : null}
                      </View>
                    </PressableScale>
                    <PressableScale
                      scaleTo={0.985}
                      style={styles.studentBody}
                      onPress={() => openRow(row)}
                      accessibilityRole="button"
                      accessibilityState={{ expanded: isOpen }}
                    >
                      <View style={styles.studentText}>
                        <View style={styles.nameRow}>
                          <Text numberOfLines={1} style={styles.studentName}>
                            {row.full_name}
                          </Text>
                          {row.marks !== null ? (
                            <Text tabular style={styles.marksText}>
                              {maxMarks !== null
                                ? t('assignments.sub.marksOf', { marks: Number(row.marks), max: Number(maxMarks) })
                                : String(Number(row.marks))}
                            </Text>
                          ) : null}
                        </View>
                        <Text variant="caption">
                          {busy
                            ? t('assignments.sub.updating')
                            : row.status === 'graded'
                              ? `${t('assignments.sub.filter.done')} · ${t('assignments.sub.status.graded')}`
                              : row.status === 'not_completed'
                                ? t('assignments.sub.notCompleted')
                                : checked
                                  ? t('assignments.sub.filter.done')
                                  : t('assignments.sub.filter.notComplete')}
                        </Text>
                        {submittedDay && checked ? (
                          <Text variant="caption" tabular>
                            {t('assignments.sub.submittedOn', { date: submittedDay })}
                          </Text>
                        ) : null}
                      </View>
                    </PressableScale>
                  </View>

                  {isOpen ? (
                    <View style={styles.gradePanel}>
                      <FieldInput
                        label={maxMarks !== null ? t('assignments.sub.marksMax', { max: Number(maxMarks) }) : t('assignments.sub.marks')}
                        value={marks}
                        onChangeText={(text) => {
                          setMarks(text);
                          setMarksError(null);
                        }}
                        keyboardType="decimal-pad"
                        placeholder={t('assignments.sub.marksPlaceholder')}
                        error={marksError}
                      />
                      <FieldInput
                        label={t('assignments.sub.feedback')}
                        value={feedback}
                        onChangeText={setFeedback}
                        multiline
                        minHeight={72}
                        placeholder={t('assignments.sub.feedbackPlaceholder')}
                      />
                      <View style={styles.gradeActions}>
                        {row.status === 'pending' ? (
                          <Button
                            label={t('assignments.sub.markNotDone')}
                            variant="secondary"
                            size="sm"
                            disabled={grade.isPending}
                            onPress={() => save(row, { status: 'not_completed' })}
                          />
                        ) : null}
                        <Button
                          label={grade.isPending ? t('assignments.sub.saving') : t('assignments.sub.saveGrade')}
                          size="sm"
                          loading={grade.isPending}
                          onPress={() => saveGrade(row)}
                        />
                      </View>
                    </View>
                  ) : null}
                </Reveal>
              );
            })}
          </View>
        )}
      </CollapsingScreen>
    </KeyboardAvoidingView>
  );
}

const createStyles = ({ colors, shadow }: Theme) =>
  StyleSheet.create({
    flex: { flex: 1 },
    chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    list: { gap: 12 },
    rowWrap: { gap: 8 },
    progressHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
    progressTrack: { height: 8, borderRadius: 4, backgroundColor: colors.divider, overflow: 'hidden', marginVertical: spacing.xs },
    progressFill: { height: '100%', borderRadius: 4, backgroundColor: colors.goodDot },
    studentCard: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      padding: 14,
      minHeight: 72,
      backgroundColor: colors.card,
      borderRadius: radius.card,
      ...shadow.card,
    },
    checkHit: { minHeight: 44, minWidth: 44, alignItems: 'center', justifyContent: 'center' },
    checkbox: { width: 24, height: 24, borderRadius: 7, borderWidth: 1.5, borderColor: colors.border, backgroundColor: colors.card, alignItems: 'center', justifyContent: 'center' },
    checkboxDone: { backgroundColor: colors.accent, borderColor: colors.accent },
    studentBody: { flex: 1 },
    studentLeft: { flexDirection: 'row', alignItems: 'center', gap: 12, flex: 1 },
    studentText: { flexShrink: 1, gap: 2 },
    nameRow: { flexDirection: 'row', alignItems: 'baseline', gap: 8 },
    studentName: { ...fonts.semibold, fontSize: 16, flex: 1 },
    marksText: { ...fonts.medium, fontSize: 13, color: colors.goodFg },
    gradePanel: {
      backgroundColor: colors.card,
      borderRadius: radius.card,
      padding: 16,
      gap: 14,
      ...shadow.card,
    },
    gradeActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 8, flexWrap: 'wrap' },
  });

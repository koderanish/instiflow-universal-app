import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useMemo, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useQueries, useQueryClient } from '@tanstack/react-query';

import { resultsApi } from '@teacher/api/services';
import { queryKeys } from '@teacher/constants/query-keys';
import { CollapsingScreen } from '@teacher/components/collapsing-screen';
import { BackButton } from '@teacher/components/ui/app-header';
import { Button } from '@teacher/components/ui/button';
import { Card } from '@teacher/components/ui/card';
import { EmptyState } from '@teacher/components/ui/empty-state';
import { ErrorState } from '@teacher/components/ui/error-state';
import { Skeleton } from '@teacher/components/ui/skeleton';
import { Text } from '@teacher/components/ui/text';
import { Modal } from '@teacher/components/ui/modal';
import { useClasses, useExams } from '@teacher/features/dashboard/hooks';
import { cardSections, isClassTeacherOf, sectionsOfClass, teachingClasses } from '@teacher/features/classes/roles';
import { subjectProgressList, type SubjectCardState } from '@teacher/features/marks/entry';
import { coveredFromCards, noExamTargets, noExamVisibleInTab, subjectNameKey, type UnresolvedMarksCombo } from '@teacher/features/marks/no-exam';
import { useT } from '@teacher/i18n';
import { PressableScale } from '@teacher/motion/pressable-scale';
import { Reveal } from '@teacher/motion/reveal';
import { fonts, radius, spacing, useStyles, type Theme } from '@teacher/theme';
import type { SchoolClass } from '@teacher/types/models';

type Tab = 'pending' | 'submitted' | 'all';

interface SubjectCard {
  key: string;
  examId: number;
  examName: string;
  classId: number;
  className: string;
  sectionId: number | null;
  sectionName: string | null;
  examScheduleId: number;
  subjectId: number;
  subject: string;
  maxMarks: number;
  editable: boolean;
  total: number;
  entered: number;
  state: SubjectCardState;
  classTeacher: boolean;
}

interface ClassGroup {
  key: string;
  examId: number;
  examName: string;
  classId: number;
  className: string;
  sectionId: number | null;
  sectionName: string | null;
  classTeacher: boolean;
  published: boolean;
  cards: SubjectCard[];
  /** Every subject in the sheet, for publish completeness (not displayed). */
  allTotal: number;
  allSubmitted: number;
}

/**
 * Marks. Exam cards answer "what needs me": pending subjects first, one tap to
 * the sheet. Class teachers also see every subject's status and publish when
 * the class (or their section) is complete.
 */
export default function MarksScreen() {
  const router = useRouter();
  const t = useT();
  const styles = useStyles(createStyles);
  const insets = useSafeAreaInsets();
  const queryClient = useQueryClient();
  const params = useLocalSearchParams<{ classId?: string; sectionId?: string; examId?: string }>();
  const classFilter = params.classId ? Number(params.classId) : null;
  const sectionFilter = params.sectionId ? Number(params.sectionId) : null;
  const examFilter = params.examId ? Number(params.examId) : null;
  const examsQuery = useExams();
  const classesQuery = useClasses();
  const [tab, setTab] = useState<Tab>('pending');
  const [confirmKey, setConfirmKey] = useState<string | null>(null);
  const [publishing, setPublishing] = useState(false);
  const [publishError, setPublishError] = useState<string | null>(null);

  const exams = useMemo(() => examsQuery.data ?? [], [examsQuery.data]);
  const classes = useMemo(() => {
    const mine = classesQuery.data ?? [];
    const seen = new Set<number>();
    const out: SchoolClass[] = [];
    for (const c of [...teachingClasses(mine), ...mine.filter(isClassTeacherOf)]) {
      if (!seen.has(c.id)) {
        seen.add(c.id);
        out.push(c);
      }
    }
    return out;
  }, [classesQuery.data]);

  const combos = useMemo(() => {
    const list: { examId: number; classId: number; sectionId: number | null }[] = [];
    for (const exam of exams) {
      if (examFilter !== null && Number.isInteger(examFilter) && exam.id !== examFilter) continue;
      for (const c of classes) {
        if (classFilter !== null && Number.isInteger(classFilter) && c.id !== classFilter) continue;
        for (const s of cardSections(c)) {
          // From a class hub, only the tapped section's cards — 1 B must
          // not list 1 A marks work.
          if (sectionFilter !== null && Number.isInteger(sectionFilter) && s.id !== sectionFilter) continue;
          list.push({ examId: exam.id, classId: c.id, sectionId: s.id });
        }
      }
    }
    return list;
  }, [exams, classes, classFilter, sectionFilter, examFilter]);

  const sheets = useQueries({
    queries: combos.map((combo) => ({
      queryKey: [...queryKeys.marks.sheet(combo.examId, combo.classId, combo.sectionId ?? 0), 'cards'],
      queryFn: () =>
        resultsApi.marksSheet({ examId: combo.examId, classId: combo.classId, sectionId: combo.sectionId ?? undefined }),
      // Counts must reflect a save made seconds ago on the sheet screen.
      staleTime: 0,
    })),
  });

  const groups: ClassGroup[] = useMemo(() => {
    const out: ClassGroup[] = [];
    combos.forEach((combo, i) => {
      const sheet = sheets[i]?.data;
      if (!sheet) return;
      const exam = exams.find((e) => e.id === combo.examId);
      const cls = classes.find((c) => c.id === combo.classId);
      if (!exam || !cls) return;
      const classTeacher = isClassTeacherOf(cls);
      const sectionName = combo.sectionId !== null ? (sectionsOfClass(cls).find((s) => s.id === combo.sectionId)?.name ?? null) : null;
      const progress = subjectProgressList(sheet).filter((p) => p.total > 0);
      const mySubjectIds = new Set((cls.subject_list ?? []).map((sub) => sub.id));
      const mySubjectNames = new Set((cls.subject_list ?? []).map((sub) => subjectNameKey(sub.name)).filter(Boolean));
      const cards: SubjectCard[] = progress
        // Only her subjects are hers to enter: a class teacher does not get
        // other teachers' subjects as her pending work. A duplicate subject
        // row (same name, different id) is still her subject.
        .filter((p) => p.editable || mySubjectIds.has(p.subjectId) || mySubjectNames.has(subjectNameKey(p.subject)))
        .map((p) => ({
          key: `${combo.examId}-${combo.classId}-${combo.sectionId ?? 0}-${p.examScheduleId}`,
          examId: combo.examId,
          examName: exam.name,
          classId: combo.classId,
          className: cls.name,
          sectionId: combo.sectionId,
          sectionName,
          examScheduleId: p.examScheduleId,
          subjectId: p.subjectId,
          subject: p.subject,
          maxMarks: p.maxMarks,
          editable: p.editable,
          total: p.total,
          entered: p.entered,
          state: p.state,
          classTeacher,
        }));
      if (cards.length === 0) return;
      out.push({
        key: `${combo.examId}-${combo.classId}-${combo.sectionId ?? 0}`,
        examId: combo.examId,
        examName: exam.name,
        classId: combo.classId,
        className: cls.name,
        sectionId: combo.sectionId,
        sectionName,
        classTeacher,
        published: sheet.students.length > 0 && sheet.students.every((s) => s.published),
        cards,
        allTotal: progress.length,
        allSubmitted: progress.filter((p) => p.state === 'submitted').length,
      });
    });
    return out;
  }, [combos, sheets, exams, classes]);

  const loading = examsQuery.isPending || classesQuery.isPending || (combos.length > 0 && sheets.some((s) => s.isPending && !s.data));
  const failed = examsQuery.isError || classesQuery.isError;

  // Assigned subjects with no displayed marks card get a clear "No exam yet"
  // card instead of silence. Coverage comes from the displayed cards only —
  // never raw sheet subjects, which are class-level: a subject scheduled for
  // the class but with no students (or no card) in her section used to count
  // as covered and vanish. An errored sheet suppresses the claim for its
  // class/section only when no other exam's sheet for it loaded.
  const noExam = useMemo(() => {
    if (loading || failed) return [];
    const covered = coveredFromCards(groups.flatMap((g) => g.cards));
    const loadedCombos = new Set<string>();
    combos.forEach((combo, i) => {
      if (sheets[i]?.data) loadedCombos.add(`${combo.classId}:${combo.sectionId ?? 0}`);
    });
    const unresolved: UnresolvedMarksCombo[] = [];
    combos.forEach((combo, i) => {
      if (!sheets[i]?.data && sheets[i]?.isError && !loadedCombos.has(`${combo.classId}:${combo.sectionId ?? 0}`)) {
        unresolved.push({ classId: combo.classId, sectionId: combo.sectionId });
      }
    });
    return noExamTargets((classesQuery.data ?? []).filter((c) => classFilter === null || !Number.isInteger(classFilter) || c.id === classFilter), covered, unresolved).filter(
      (target) => sectionFilter === null || !Number.isInteger(sectionFilter) || target.sectionId === sectionFilter,
    );
  }, [loading, failed, groups, combos, sheets, classesQuery.data, classFilter, sectionFilter]);
  const visibleNoExam = noExamVisibleInTab(tab) ? noExam : [];

  const counts = useMemo(() => {
    let pending = 0;
    let submitted = 0;
    for (const g of groups) {
      for (const c of g.cards) {
        if (c.state === 'submitted') submitted += 1;
        else pending += 1;
      }
    }
    return { pending, submitted, all: pending + submitted + noExam.length };
  }, [groups, noExam.length]);

  const visibleGroups = useMemo(
    () =>
      groups
        .map((g) => ({
          ...g,
          cards: g.cards.filter((c) => (tab === 'all' ? true : tab === 'submitted' ? c.state === 'submitted' : c.state !== 'submitted')),
        }))
        .filter((g) => g.cards.length > 0),
    [groups, tab],
  );

  // Coming back from the sheet (or anywhere) refreshes card counts without
  // a manual pull. First focus is the mount fetch, so it is skipped.
  const firstFocus = useRef(true);
  useFocusEffect(
    useCallback(() => {
      if (firstFocus.current) {
        firstFocus.current = false;
        return;
      }
      void queryClient.invalidateQueries({ queryKey: queryKeys.marks.all });
    }, [queryClient]),
  );

  const openSheet = (card: SubjectCard) => {
    router.push({
      pathname: '/teacher/(app)/marks/enter',
      params: {
        examId: String(card.examId),
        classId: String(card.classId),
        ...(card.sectionId !== null ? { sectionId: String(card.sectionId) } : {}),
        subjectId: String(card.subjectId),
      },
    });
  };

  const confirmGroup = confirmKey !== null ? groups.find((g) => g.key === confirmKey) ?? null : null;

  const doPublish = async () => {
    if (!confirmGroup || publishing) return;
    setPublishing(true);
    setPublishError(null);
    try {
      await resultsApi.recalculate({
        examId: confirmGroup.examId,
        classId: confirmGroup.classId,
        sectionId: confirmGroup.sectionId ?? undefined,
      });
      await resultsApi.publish({
        examId: confirmGroup.examId,
        classId: confirmGroup.classId,
        sectionId: confirmGroup.sectionId ?? undefined,
      });
      setConfirmKey(null);
      await queryClient.invalidateQueries({ queryKey: ['results'] });
      await queryClient.invalidateQueries({ queryKey: ['marks'] });
    } catch {
      setPublishError(t('marks.publishFailed'));
    } finally {
      setPublishing(false);
    }
  };

  return (
    <View style={styles.screen}>
      <CollapsingScreen
        title={t('marks.title')}
        subtitle={t('marks.subtitleV2')}
        leading={<BackButton onBack={() => (router.canGoBack() ? router.back() : router.replace('/teacher/(app)/(tabs)'))} />}
        refreshing={examsQuery.isRefetching || classesQuery.isRefetching || sheets.some((s) => s.isRefetching)}
        onRefresh={() => {
          void examsQuery.refetch();
          void classesQuery.refetch();
          void queryClient.invalidateQueries({ queryKey: queryKeys.marks.all });
        }}
      >
        {!failed ? (
          <View style={styles.tabs} accessibilityRole="tablist">
            {(['pending', 'submitted', 'all'] as const).map((key) => {
              const active = tab === key;
              const count = key === 'pending' ? counts.pending : key === 'submitted' ? counts.submitted : counts.all;
              const label = key === 'pending' ? t('marks.tabs.pending') : key === 'submitted' ? t('marks.tabs.submitted') : t('marks.tabs.all');
              return (
                <PressableScale
                  key={key}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: active }}
                  accessibilityLabel={label}
                  onPress={() => setTab(key)}
                  style={[styles.tab, active && styles.tabActive]}
                >
                  <Text variant="caption" style={active ? styles.tabTextActive : undefined}>
                    {label} {count}
                  </Text>
                </PressableScale>
              );
            })}
          </View>
        ) : null}

        {!loading && !failed && sheets.some((s) => s.isError && !s.data) ? (
          <PressableScale
            accessibilityRole="alert"
            onPress={() => void queryClient.invalidateQueries({ queryKey: queryKeys.marks.all })}
            style={styles.sheetError}
          >
            <Text variant="caption" style={styles.sheetErrorText}>
              {t('errors.genericTitle')} — {t('common.tryAgain')}
            </Text>
          </PressableScale>
        ) : null}

        {loading ? (
          <View style={styles.list} accessibilityLabel={t('common.loading')}>
            <Skeleton height={132} />
            <Skeleton height={132} />
          </View>
        ) : failed ? (
          <Card>
            <ErrorState error={examsQuery.error ?? classesQuery.error} onRetry={() => { void examsQuery.refetch(); void classesQuery.refetch(); }} />
          </Card>
        ) : visibleGroups.length === 0 && visibleNoExam.length === 0 ? (
          <Card>
            <EmptyState
              icon="ribbon-outline"
              title={t(tab === 'pending' ? 'marks.emptyCaughtUpTitle' : 'marks.emptyTitle')}
              message={t(tab === 'pending' ? 'marks.emptyCaughtUp' : 'marks.emptyNone')}
            />
          </Card>
        ) : (
          <View style={styles.list}>
            {visibleGroups.map((group, gi) => {
              const complete = group.allSubmitted;
              const publishable = group.classTeacher && group.allTotal > 0 && complete === group.allTotal;
              return (
                <Reveal key={group.key} index={gi}>
                  <View style={styles.groupCard}>
                    <Text variant="label">
                      {group.examName} · {group.className}
                      {group.sectionName ? ` · ${group.sectionName}` : ''}
                    </Text>
                    {group.classTeacher ? (
                      <Text variant="caption">
                        {t('marks.completion', { done: complete, total: group.allTotal })}
                      </Text>
                    ) : null}
                    <View style={styles.cards}>
                      {group.cards.map((card) => (
                        <View key={card.key} style={styles.card}>
                          <View style={styles.cardHead}>
                            <Text variant="label" numberOfLines={1} style={styles.cardTitle}>
                              {card.subject}
                            </Text>
                            <View style={[styles.pill, card.state === 'submitted' ? styles.pillDone : card.state === 'draft' ? styles.pillDraft : styles.pillPending]}>
                              <Text variant="caption" style={styles.pillText}>
                                {card.state === 'submitted' ? t('marks.state.submitted') : card.state === 'draft' ? t('marks.state.draft') : t('marks.state.pending')}
                              </Text>
                            </View>
                          </View>
                          <Text variant="caption" numberOfLines={1}>
                            {t('marks.cardMeta', { entered: card.entered, total: card.total, max: card.maxMarks })}
                          </Text>
                          <View style={styles.cardActions}>
                            {card.editable && card.state !== 'submitted' ? (
                              <Button label={t('marks.cardEnter')} icon="create-outline" onPress={() => openSheet(card)} />
                            ) : null}
                            {card.state === 'submitted' && card.editable ? (
                              <Button label={t('marks.cardEdit')} variant="secondary" onPress={() => openSheet(card)} />
                            ) : null}
                            {card.state === 'submitted' && !card.editable ? (
                              <Button label={t('marks.cardView')} variant="secondary" onPress={() => openSheet(card)} />
                            ) : null}
                            {!card.editable && card.state !== 'submitted' ? (
                              <Button label={t('marks.cardView')} variant="secondary" onPress={() => openSheet(card)} />
                            ) : null}
                          </View>
                        </View>
                      ))}
                    </View>
                    {group.classTeacher ? (
                      group.published ? (
                        <Button label={t('marks.alreadyPublished')} icon="checkmark-circle-outline" onPress={() => undefined} disabled fullWidth />
                      ) : (
                        <Button
                          label={publishable ? t('marks.publish') : t('marks.publishLocked', { done: complete, total: group.allTotal })}
                          icon="megaphone-outline"
                          onPress={() => (publishable ? setConfirmKey(group.key) : undefined)}
                          disabled={!publishable}
                          fullWidth
                        />
                      )
                    ) : null}
                  </View>
                </Reveal>
              );
            })}
            {visibleNoExam.map((target) => (
              <View key={`no-exam-${target.key}`} style={styles.groupCard}>
                <Text variant="label">{target.label}</Text>
                <View style={styles.card}>
                  <View style={styles.cardHead}>
                    <Text variant="label" numberOfLines={1} style={styles.cardTitle}>
                      {target.subjectName ?? target.label}
                    </Text>
                    <View style={[styles.pill, styles.pillPending]}>
                      <Text variant="caption" style={styles.pillText}>
                        {t('marks.noExam')}
                      </Text>
                    </View>
                  </View>
                  <Text variant="caption">{t('marks.noExamMessage')}</Text>
                </View>
              </View>
            ))}
          </View>
        )}
        <View style={{ height: Math.max(insets.bottom, spacing.lg) }} />
      </CollapsingScreen>

      <Modal visible={confirmGroup !== null} onClose={() => setConfirmKey(null)} title={t('marks.confirmTitle')}>
        {confirmGroup ? (
          <View style={styles.confirmBody}>
            <Text variant="caption">
              {t('marks.confirmMeta', {
                exam: confirmGroup.examName,
                className: confirmGroup.className,
                section: confirmGroup.sectionName ? ` · ${confirmGroup.sectionName}` : '',
                done: confirmGroup.allSubmitted,
                total: confirmGroup.allTotal,
              })}
            </Text>
            <Text variant="caption">{t('marks.confirmWarn')}</Text>
            {publishError ? (
              <Text variant="caption" style={styles.publishError}>
                {publishError}
              </Text>
            ) : null}
            <View style={styles.confirmActions}>
              <Button label={t('common.cancel')} variant="secondary" onPress={() => setConfirmKey(null)} disabled={publishing} />
              <Button label={publishing ? t('marks.publishing') : t('marks.publish')} onPress={() => void doPublish()} loading={publishing} disabled={publishing} />
            </View>
          </View>
        ) : null}
      </Modal>

      <View style={[styles.barSpacer, { paddingBottom: Math.max(insets.bottom, spacing.md) }]} />
    </View>
  );
}

const createStyles = ({ colors, shadow }: Theme) =>
  StyleSheet.create({
    screen: { flex: 1, backgroundColor: colors.bg },
    tabs: { flexDirection: 'row', gap: spacing.sm },
    tab: {
      paddingHorizontal: spacing.md + 2,
      paddingVertical: spacing.sm,
      borderRadius: radius.full,
      backgroundColor: colors.card,
      ...shadow.card,
    },
    tabActive: { backgroundColor: colors.accent },
    tabTextActive: { color: colors.onAccent },
    list: { gap: spacing.md },
    groupCard: { gap: spacing.sm, padding: spacing.md + 2, backgroundColor: colors.card, borderRadius: radius.card, ...shadow.card },
    cards: { gap: spacing.sm },
    card: { gap: 6, padding: spacing.md, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border },
    cardHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
    cardTitle: { flex: 1 },
    pill: { paddingHorizontal: spacing.sm, paddingVertical: 2, borderRadius: radius.full },
    pillPending: { backgroundColor: colors.warnBg },
    pillDraft: { backgroundColor: colors.accentTint },
    pillDone: { backgroundColor: colors.goodBg },
    pillText: { ...fonts.semibold, fontSize: 11 },
    cardActions: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.xs },
    confirmBody: { gap: spacing.md },
    confirmActions: { flexDirection: 'row', gap: spacing.sm, justifyContent: 'flex-end' },
    publishError: { ...fonts.semibold, color: colors.badFg },
    barSpacer: { paddingHorizontal: spacing.xl },
    sheetError: { paddingHorizontal: spacing.md, paddingVertical: spacing.sm, borderRadius: radius.md, backgroundColor: colors.badBg },
    sheetErrorText: { color: colors.badFg },
  });

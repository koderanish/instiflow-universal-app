import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';

import { useSubmitLock } from '@shared/hooks/use-submit-lock';
import { CollapsingScreen } from '@teacher/components/collapsing-screen';
import { BackButton } from '@teacher/components/ui/app-header';
import { Button } from '@teacher/components/ui/button';
import { Card } from '@teacher/components/ui/card';
import { ChoiceChip } from '@teacher/components/ui/choice-chip';
import { EmptyState } from '@teacher/components/ui/empty-state';
import { ErrorState } from '@teacher/components/ui/error-state';
import { Modal } from '@teacher/components/ui/modal';
import { SkeletonList } from '@teacher/components/ui/skeleton';
import { Text } from '@teacher/components/ui/text';
import { FieldInput } from '@teacher/components/form/field-input';
import {
  datesWithLogs,
  dayRows,
  daySummary,
  groupLogsBySubject,
  logForSlot,
  monthGrid,
  monthRange,
  progressPercent,
  syllabusLines,
  type DayLogRow,
} from '@teacher/features/class-log/day-log';
import { chipScrollOffset } from '@teacher/features/class-log/chip-scroll';
import { allTargetProgress, setupChecklist, taughtTopicKeys, unitsForTarget, type TargetProgress } from '@teacher/features/class-log/progress';
import { useSaveAssignment } from '@teacher/features/assignments/hooks';
import { useSaveDailyLog, useUpdateDailyLog, useClassLogs } from '@teacher/features/class-log/hooks';
import { useClasses } from '@teacher/features/dashboard/hooks';
import { assignedTargets, teachingTargets, presetTeachingTarget } from '@teacher/features/classes/roles';
import { usePeriods, useTimetable } from '@teacher/features/schedule/hooks';
import { useSyllabus } from '@teacher/features/syllabus/hooks';
import { buildDayPeriods, displayTime, findClassForSlot, weekdayKey } from '@teacher/features/today/plan';
import { useNow } from '@teacher/features/today/use-now';
import { monthName, useLocale, useT, weekdayShort } from '@teacher/i18n';
import { PressableScale } from '@teacher/motion/pressable-scale';
import { Reveal } from '@teacher/motion/reveal';
import { nowIST, todayIST } from '@teacher/utils/date-ist';
import { fonts, radius, spacing, useStyles, useTheme, type Theme } from '@teacher/theme';
import type { ClassLogEntry } from '@teacher/types/models';
type Tab = 'today' | 'history';

/**
 * Daily Class Log — a teaching-progress tracker, not a plain log book.
 *
 * - Today: the timetable builds the day automatically (subject + class come
 *   from the slot, never picked by hand). Complete Class walks
 *   Unit -> Chapter -> Topic, all from the syllabus.
 * - History: month grid, then the selected day's progress (day plan vs logs),
 *   then the day's logs, then per-subject syllabus progress.
 */
export default function ClassLogScreen({ showBack = true }: { showBack?: boolean }) {
  const router = useRouter();
  const t = useT();
  const locale = useLocale();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const now = useNow();
  const ist = useMemo(() => nowIST(now), [now]);
  const istWallClock = useMemo(() => new Date(ist.year, ist.month - 1, ist.day, ist.hour, ist.minute), [ist]);
  const todayISO = todayIST(now);
  const nowMin = ist.hour * 60 + ist.minute;

  const timetableQuery = useTimetable();
  const periodsQuery = usePeriods();
  const todayLogsQuery = useClassLogs(todayISO, todayISO);
  // Every log, for syllabus progress evidence (same read as the Syllabus screen).
  const allLogsQuery = useClassLogs();
  const syllabusQuery = useSyllabus();
  const classesQuery = useClasses();

  const params = useLocalSearchParams<{ view?: string; classId?: string; sectionId?: string; targetKey?: string }>();
  // Deep-link support: classes/[id] links here with view=history.
  // The initializer runs once, so later param changes never yank the tab.
  const [tab, setTab] = useState<Tab>(params.view === 'history' ? 'history' : 'today');
  const [selectedISO, setSelectedISO] = useState<string>(todayISO);
  const [viewYear, setViewYear] = useState<number>(Number(todayISO.slice(0, 4)));
  const [viewMonth, setViewMonth] = useState<number>(Number(todayISO.slice(5, 7)));
  const month = useMemo(() => monthRange(viewYear, viewMonth), [viewYear, viewMonth]);
  const historyQuery = useClassLogs(month.from, month.to, 500, tab === 'history');
  const [completing, setCompleting] = useState<DayLogRow | null>(null);
  const [adding, setAdding] = useState(false);
  const [addTargetKey, setAddTargetKey] = useState<string | null>(null);
  const [pickedUnitId, setPickedUnitId] = useState<string | null>(null);
  const [pickedChapterId, setPickedChapterId] = useState<string | null>(null);
  const [editing, setEditing] = useState<ClassLogEntry | null>(null);
  const [topic, setTopic] = useState('');
  const [topicDone, setTopicDone] = useState(true);
  const [homework, setHomework] = useState('');
  const [publishAsAssignment, setPublishAsAssignment] = useState(false);
  const [remarks, setRemarks] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const targetChipScrollRef = useRef<ScrollView>(null);
  const targetChipLayouts = useRef(new Map<string, { x: number; width: number }>());
  const targetChipViewportWidth = useRef(0);

  const save = useSaveDailyLog();
  const update = useUpdateDailyLog();
  const saveAssignment = useSaveAssignment();
  const submitLock = useSubmitLock();
  const busy = save.isPending || update.isPending || saveAssignment.isPending;

  const timetableSlots = useMemo(() => timetableQuery.data ?? [], [timetableQuery.data]);
  const periodDefs = useMemo(() => periodsQuery.data ?? [], [periodsQuery.data]);
  const syllabusUnits = useMemo(() => syllabusQuery.data ?? [], [syllabusQuery.data]);

  const myTargets = useMemo(() => assignedTargets(classesQuery.data ?? []), [classesQuery.data]);
  const dayPeriods = useMemo(
    () => buildDayPeriods(timetableSlots, periodDefs, weekdayKey(istWallClock), classesQuery.data === undefined ? undefined : myTargets),
    [timetableSlots, periodDefs, istWallClock, classesQuery.data, myTargets],
  );
  const logs = useMemo(() => todayLogsQuery.data ?? [], [todayLogsQuery.data]);
  const rows = useMemo(() => dayRows(dayPeriods, logs, todayISO, nowMin), [dayPeriods, logs, todayISO, nowMin]);
  const summary = useMemo(() => daySummary(rows.map((r) => r.status)), [rows]);
  const historyLogs = useMemo(() => historyQuery.data ?? [], [historyQuery.data]);
  const dotted = useMemo(() => datesWithLogs(historyLogs), [historyLogs]);
  const grid = useMemo(() => monthGrid(viewYear, viewMonth, todayISO), [viewYear, viewMonth, todayISO]);
  const historyEntries = useMemo(() => historyLogs.filter((l) => l.date.slice(0, 10) === selectedISO), [historyLogs, selectedISO]);
  const historyGroups = useMemo(() => groupLogsBySubject(historyEntries), [historyEntries]);

  // Selected day's plan vs its logs: "3 of 4 topics completed".
  const selectedDayProgress = useMemo(() => {
    const [y, m, d] = selectedISO.split('-').map(Number);
    if (!y || !m || !d) return { total: 0, completed: 0, percentage: 0 };
    const planned = buildDayPeriods(
      timetableSlots,
      periodDefs,
      weekdayKey(new Date(y, m - 1, d, 12)),
      classesQuery.data === undefined ? undefined : myTargets,
    ).filter((p) => p.slot.classLevel);
    const completed = planned.filter((p) => logForSlot(historyLogs, p.slot, selectedISO) !== null).length;
    return { total: planned.length, completed, percentage: progressPercent(completed, planned.length) };
  }, [timetableSlots, periodDefs, historyLogs, selectedISO, classesQuery.data, myTargets]);

  // Syllabus progress for EVERY assigned class/section/subject, not only
  // today's periods — one shared counting rule with the Syllabus screen.
  const myTeachingTargets = useMemo(() => teachingTargets(classesQuery.data ?? []), [classesQuery.data]);
  const progressList = useMemo(
    () => allTargetProgress(myTeachingTargets, syllabusUnits, allLogsQuery.data ?? []),
    [myTeachingTargets, syllabusUnits, allLogsQuery.data]
  );
  const setup = useMemo(() => {
    const sections = (classesQuery.data ?? []).flatMap((c) =>
      (c.class_teacher_sections ?? []).map((sec) => ({
        label: `${c.name} ${sec.name}`,
        studentCount: sec.student_count ?? 0,
      }))
    );
    return setupChecklist(progressList, sections);
  }, [classesQuery.data, progressList]);

  const loading = timetableQuery.isPending || periodsQuery.isPending || todayLogsQuery.isPending;
  const failed =
    (timetableQuery.isError && timetableQuery.data === undefined) ||
    (periodsQuery.isError && periodsQuery.data === undefined) ||
    (todayLogsQuery.isError && todayLogsQuery.data === undefined);
  const [refreshing, setRefreshing] = useState(false);

  const shiftMonth = (delta: -1 | 1) => {
    const d = new Date(viewYear, viewMonth - 1 + delta, 1);
    setViewYear(d.getFullYear());
    setViewMonth(d.getMonth() + 1);
  };

  const goToday = () => {
    setViewYear(Number(todayISO.slice(0, 4)));
    setViewMonth(Number(todayISO.slice(5, 7)));
    setSelectedISO(todayISO);
  };

  const normText = (v: string | null | undefined) => String(v ?? '').trim().replace(/\s+/g, ' ').toLowerCase();
  const resetPicker = () => {
    setPickedUnitId(null);
    setPickedChapterId(null);
  };

  /** Next incomplete topic for a target, pre-picked in the log form. */
  const suggestNext = (target: (typeof myTeachingTargets)[number] | null) => {
    if (!target) return;
    const taught = taughtTopicKeys(allLogsQuery.data ?? [], target);
    for (const unit of unitsForTarget(syllabusUnits, target)) {
      for (const chapter of unit.chapters) {
        const done =
          String(chapter.status ?? '').toLowerCase() === 'completed' ||
          taught.has(`${unit.title.trim().toLowerCase()}|${chapter.title.trim().toLowerCase()}`);
        if (!done) {
          setPickedUnitId(unit.id);
          setPickedChapterId(chapter.id);
          setTopic(chapter.title);
          return;
        }
      }
    }
  };

  const openComplete = (row: DayLogRow) => {
    setEditing(null);
    setAdding(false);
    resetPicker();
    setTopic(row.log?.topic ?? '');
    setTopicDone(true);
    setHomework(row.log?.homework ?? '');
    setPublishAsAssignment(false);
    setRemarks(row.log?.notes ?? '');
    setFormError(null);
    setCompleting(row);
    if (!row.log) {
      const target = myTeachingTargets.find(
        (tg) =>
          normText(tg.subjectName) === normText(row.subject) &&
          normText(`${tg.className}${tg.sectionName ? ` · ${tg.sectionName}` : ''}`) === normText(row.classLabel)
      );
      suggestNext(target ?? null);
    }
  };

  /** Log any assigned class/section/subject, even with no period today. */
  const openAdd = () => {
    setEditing(null);
    setCompleting(null);
    resetPicker();
    // From a class hub, preset that exact class/section — never the
    // first assigned target.
    const presetClassId = params.classId ? Number(params.classId) : null;
    const presetSectionId = params.sectionId ? Number(params.sectionId) : null;
    // Hub preset wins over any earlier choice: exact target key first,
    // then first assigned subject of the tapped class/section.
    const preset =
      myTeachingTargets.find((tg) => tg.key === params.targetKey) ??
      presetTeachingTarget(myTeachingTargets, presetClassId, presetSectionId);
    setAddTargetKey(preset?.key ?? myTeachingTargets[0]?.key ?? null);
    setTopic('');
    setTopicDone(true);
    setHomework('');
    setPublishAsAssignment(false);
    setRemarks('');
    setFormError(null);
    setAdding(true);
    suggestNext(
      myTeachingTargets.find((tg) => tg.key === (preset?.key ?? addTargetKey ?? myTeachingTargets[0]?.key)) ??
        myTeachingTargets[0] ??
        null,
    );
  };

  const openEdit = (entry: ClassLogEntry) => {
    setCompleting(null);
    setAdding(false);
    setTopic(entry.topic);
    setTopicDone(entry.topicProgress >= 100 || entry.completedTopics.length > 0);
    setHomework(entry.homework ?? '');
    setRemarks(entry.notes);
    setFormError(null);
    setEditing(entry);
  };

  const closeModal = () => {
    if (busy) return;
    setCompleting(null);
    setAdding(false);
    setEditing(null);
    setFormError(null);
  };

  // The assigned target the open modal is about (Add chooser or timetable row).
  const addTarget = myTeachingTargets.find((target) => target.key === addTargetKey) ?? myTeachingTargets[0] ?? null;
  const completingTarget = completing
    ? myTeachingTargets.find(
        (target) =>
          normText(target.subjectName) === normText(completing.subject) &&
          normText(`${target.className}${target.sectionName ? ` · ${target.sectionName}` : ''}`) === normText(completing.classLabel)
      ) ?? null
    : null;
  const modalTarget = adding ? addTarget : completingTarget;
  const modalUnits = useMemo(
    () => (modalTarget ? unitsForTarget(syllabusUnits, modalTarget) : []),
    [modalTarget, syllabusUnits]
  );
  const pickedUnit = modalUnits.find((u) => u.id === pickedUnitId) ?? modalUnits[0] ?? null;
  const pickedChapter = pickedUnit?.chapters.find((c) => c.id === pickedChapterId) ?? null;

  const scrollSelectedTargetChip = () => {
    if (!adding || !addTarget) return;
    const offset = chipScrollOffset(
      targetChipLayouts.current.get(addTarget.key),
      targetChipViewportWidth.current,
    );
    if (offset !== null) {
      targetChipScrollRef.current?.scrollTo({ x: offset, animated: true });
    }
  };

  useEffect(() => {
    if (!adding) return;
    const timer = setTimeout(scrollSelectedTargetChip, 80);
    return () => clearTimeout(timer);
    // scrollSelectedTargetChip reads the latest refs and selected target.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [adding, addTarget?.key]);

  const submit = () => {
    if (busy) return;
    if (editing) {
      if (topic.trim() === '') {
        setFormError(t('classlog.modal.topicRequired'));
        return;
      }
      if (!submitLock.acquire()) return;
      update.mutate(
        { id: editing.id, patch: { topic: topic.trim(), homework: homework.trim(), notes: remarks.trim() } },
        {
          onSuccess: () => closeModal(),
          onError: () => setFormError(t('classlog.modal.failed')),
          onSettled: () => {
            submitLock.release();
          },
        }
      );
      return;
    }
    if (adding) {
      if (!addTarget) return;
      if (topic.trim() === '') {
        setFormError(t('classlog.modal.topicRequired'));
        return;
      }
      const already = logs.some(
        (l) =>
          normText(l.className) === normText(addTarget.className) &&
          normText(l.section) === normText(addTarget.sectionName) &&
          normText(l.subject) === normText(addTarget.subjectName)
      );
      if (already) {
        setFormError(t('classlog.modal.alreadyLogged'));
        return;
      }
      if (!submitLock.acquire()) return;
      save.mutate(
        {
          entry: {
            date: todayISO,
            time: '',
            className: addTarget.className,
            section: addTarget.sectionName ?? '',
            subject: addTarget.subjectName ?? '',
            timetableSlotId: null,
            homework: homework.trim(),
            unitTitle: pickedChapter ? (pickedUnit?.title ?? '') : '',
            chapterTitle: pickedChapter?.title ?? '',
            topic: topic.trim(),
            completedTopics: topicDone ? [pickedChapter?.title ?? topic.trim()] : [],
            topicProgress: topicDone ? 100 : 0,
            notes: remarks.trim(),
          },
        },
        {
          onSuccess: () => {
            const trimmedHomework = homework.trim();
            if (publishAsAssignment && trimmedHomework.length > 0) {
              const tomorrowDate = new Date(ist.year, ist.month - 1, ist.day + 1);
              const tomorrowISO = `${tomorrowDate.getFullYear()}-${String(tomorrowDate.getMonth() + 1).padStart(2, '0')}-${String(tomorrowDate.getDate()).padStart(2, '0')}`;
              saveAssignment.mutate(
                {
                  input: {
                    title: `${addTarget.subjectName ? `${addTarget.subjectName}: ` : ''}${topic.trim()}`.slice(0, 120),
                    description: trimmedHomework,
                    class_id: addTarget.classId,
                    subject_id: addTarget.subjectId,
                    due_date: tomorrowISO,
                    status: 'active',
                  },
                },
                { onSettled: () => closeModal() }
              );
            } else {
              closeModal();
            }
          },
          onError: () => setFormError(t('classlog.modal.failed')),
          onSettled: () => {
            submitLock.release();
          },
        }
      );
      return;
    }
    if (!completing) return;
    if (topic.trim() === '') {
      setFormError(t('classlog.modal.topicRequired'));
      return;
    }
    const trimmedTopic = topic.trim();
    const trimmedHomework = homework.trim();
    const shouldPublishHomework = publishAsAssignment && trimmedHomework.length > 0;
    const matchedSlot = timetableSlots.find((s) => String(s.id) === String(completing.slotId));
    const matchedClass = matchedSlot ? findClassForSlot(matchedSlot, classesQuery.data ?? []) : null;
    const tomorrowDate = new Date(ist.year, ist.month - 1, ist.day + 1);
    const tomorrowISO = `${tomorrowDate.getFullYear()}-${String(tomorrowDate.getMonth() + 1).padStart(2, '0')}-${String(tomorrowDate.getDate()).padStart(2, '0')}`;
    if (!submitLock.acquire()) return;
    save.mutate(
      {
        entry: {
          date: todayISO,
          time: `${displayTime(completing.startTime)} - ${displayTime(completing.endTime)}`,
          className: completing.classLabel.split(' · ')[0] ?? completing.classLabel,
          section: completing.classLabel.includes(' · ') ? completing.classLabel.split(' · ').slice(1).join(' · ') : '',
          subject: completing.subject,
          timetableSlotId: completing.slotId,
          homework: trimmedHomework,
          unitTitle: pickedChapter ? (pickedUnit?.title ?? '') : '',
          chapterTitle: pickedChapter?.title ?? '',
          topic: trimmedTopic,
          completedTopics: topicDone ? [pickedChapter?.title ?? trimmedTopic] : [],
          topicProgress: topicDone ? 100 : 0,
          notes: remarks.trim(),
        },
      },
      {
        onSuccess: () => {
          if (shouldPublishHomework && matchedClass) {
            saveAssignment.mutate(
              {
                input: {
                  title: `${completing.subject ? `${completing.subject}: ` : ''}${trimmedTopic}`.slice(0, 120),
                  description: trimmedHomework,
                  class_id: matchedClass.id,
                  subject_id: teachingTargets(classesQuery.data ?? []).find((target) => target.classId === matchedClass.id && target.subjectName?.toLowerCase() === completing.subject.toLowerCase())?.subjectId ?? null,
                  due_date: tomorrowISO,
                  status: 'active',
                },
              },
              { onSettled: () => closeModal() }
            );
          } else {
            closeModal();
          }
        },
        onError: () => setFormError(t('classlog.modal.failed')),
        onSettled: () => {
          submitLock.release();
        },
      }
    );
  };

  const modalOpen = editing !== null || completing !== null || adding;
  const modalInfo = editing
    ? { classLabel: `${editing.className}${editing.section ? ` · ${editing.section}` : ''}`, subject: editing.subject, time: editing.time || editing.date }
    : completing
      ? { classLabel: completing.classLabel, subject: completing.subject, time: `${displayTime(completing.startTime)} - ${displayTime(completing.endTime)}` }
      : adding && addTarget
        ? { classLabel: `${addTarget.className}${addTarget.sectionName ? ` · ${addTarget.sectionName}` : ''}`, subject: addTarget.subjectName ?? '', time: todayISO }
        : null;

  const openSyllabus = (classLabel?: string) => {
    if (classLabel) {
      router.push({ pathname: '/teacher/(app)/syllabus', params: { class: classLabel } });
    } else {
      router.push({ pathname: '/teacher/(app)/syllabus' });
    }
  };

  const refetchAll = async () => {
    const tasks: Promise<unknown>[] = [
      classesQuery.refetch(),
      timetableQuery.refetch(),
      periodsQuery.refetch(),
      todayLogsQuery.refetch(),
      allLogsQuery.refetch(),
      syllabusQuery.refetch(),
    ];
    if (tab === 'history') tasks.push(historyQuery.refetch());
    await Promise.allSettled(tasks);
  };

  const onRefresh = async () => {
    setRefreshing(true);
    try {
      await refetchAll();
    } finally {
      setRefreshing(false);
    }
  };

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.flex}>
      <CollapsingScreen
        title={t('classlog.title')}
        subtitle={t('classlog.subtitle')}
        leading={showBack ? <BackButton onBack={() => (router.canGoBack() ? router.back() : router.replace('/teacher/(app)/(tabs)'))} /> : undefined}
        refreshing={refreshing}
        onRefresh={() => void onRefresh()}
      >
        <View style={styles.tabs} accessibilityRole="tablist">
          <PressableScale
            accessibilityRole="tab"
            accessibilityState={{ selected: tab === 'today' }}
            accessibilityLabel={t('classlog.tabs.today')}
            onPress={() => setTab('today')}
            style={[styles.tab, tab === 'today' && styles.tabActive]}
          >
            <Text variant="caption" style={tab === 'today' ? styles.tabTextActive : undefined}>
              {t('classlog.tabs.today')}
            </Text>
          </PressableScale>
          <PressableScale
            accessibilityRole="tab"
            accessibilityState={{ selected: tab === 'history' }}
            accessibilityLabel={t('classlog.tabs.history')}
            onPress={() => setTab('history')}
            style={[styles.tab, tab === 'history' && styles.tabActive]}
          >
            <Text variant="caption" style={tab === 'history' ? styles.tabTextActive : undefined}>
              {t('classlog.tabs.history')}
            </Text>
          </PressableScale>
        </View>

        {(classesQuery.isError && classesQuery.data === undefined) || (syllabusQuery.isError && syllabusQuery.data === undefined) ? (
          <PressableScale accessibilityRole="alert" onPress={() => void onRefresh()} style={styles.auxError}>
            <Ionicons name="alert-circle-outline" size={18} color={colors.badFg} />
            <Text variant="caption" style={styles.auxErrorText}>
              {t('errors.genericTitle')} — {t('common.tryAgain')}
            </Text>
          </PressableScale>
        ) : null}

        {tab === 'today' ? (
          loading ? (
            <SkeletonList count={4} label={t('common.loading')} />
          ) : failed ? (
            <Card>
              <ErrorState error={timetableQuery.error ?? periodsQuery.error ?? todayLogsQuery.error} onRetry={refetchAll} />
            </Card>
          ) : rows.length === 0 ? (
            <View style={styles.list}>
              <Card>
                <EmptyState
                  icon="calendar-outline"
                  title={t('classlog.noClasses')}
                  message={t('classlog.noClassesHint')}
                  actionLabel={t('classlog.viewSchedule')}
                  onAction={() => router.push('/teacher/(app)/(tabs)/schedule')}
                />
              </Card>
              {myTeachingTargets.length > 0 ? <Button label={t('classlog.addLog')} onPress={openAdd} /> : null}
              <SetupChecklistCard setup={setup} />
              <SyllabusProgressCard
                title={t('classlog.progress.overall')}
                subjects={progressList}
                emptyMessage={t('classlog.progress.noSyllabusYet')}
                viewLabel={t('classlog.progress.viewSyllabus')}
                onView={() => openSyllabus()}
              />
            </View>
          ) : (
            <View style={styles.list}>
              <Text variant="caption">
                {t('classlog.summary', { total: summary.total, completed: summary.completed, pending: summary.pending, upcoming: summary.upcoming })}
              </Text>
              {myTeachingTargets.length > 0 ? <Button label={t('classlog.addLog')} onPress={openAdd} /> : null}
              <SetupChecklistCard setup={setup} />
              {rows.map((row, i) => (
                <Reveal key={row.key} index={i}>
                  <View style={styles.rowCard}>
                    <Text variant="caption" tabular>
                      {displayTime(row.startTime)} - {displayTime(row.endTime)}
                    </Text>
                    <Text variant="label" numberOfLines={1}>
                      {row.subject || row.classLabel}
                    </Text>
                    <Text variant="caption" numberOfLines={1}>
                      {row.classLabel}
                    </Text>
                    {row.status === 'completed' && row.log ? (
                      <LogSyllabusLines log={row.log} />
                    ) : null}
                    <View style={styles.rowFoot}>
                      <StatusPill status={row.status} />
                      {row.status === 'pending' ? (
                        <Button label={t('classlog.complete')} onPress={() => openComplete(row)} />
                      ) : row.status === 'completed' && row.log ? (
                        <Button label={t('classlog.edit')} variant="secondary" onPress={() => openEdit(row.log!)} />
                      ) : null}
                    </View>
                  </View>
                </Reveal>
              ))}
              <SyllabusProgressCard
                title={t('classlog.progress.overall')}
                subjects={progressList}
                emptyMessage={t('classlog.progress.noSyllabusYet')}
                viewLabel={t('classlog.progress.viewSyllabus')}
                onView={() => openSyllabus()}
              />
            </View>
          )
        ) : (
          <View style={styles.list}>
            <View style={styles.monthHead}>
              <PressableScale
                accessibilityRole="button"
                accessibilityLabel={t('classlog.history.prevMonth')}
                onPress={() => shiftMonth(-1)}
                hitSlop={12}
                style={styles.monthArrow}
              >
                <Ionicons name="chevron-back" size={20} color={colors.faint} />
              </PressableScale>
              <Text variant="label">
                {monthName(locale, viewMonth)} {viewYear}
              </Text>
              <PressableScale
                accessibilityRole="button"
                accessibilityLabel={t('classlog.history.nextMonth')}
                accessibilityState={{ disabled: viewYear > Number(todayISO.slice(0, 4)) || (viewYear === Number(todayISO.slice(0, 4)) && viewMonth >= Number(todayISO.slice(5, 7))) }}
                disabled={viewYear > Number(todayISO.slice(0, 4)) || (viewYear === Number(todayISO.slice(0, 4)) && viewMonth >= Number(todayISO.slice(5, 7)))}
                onPress={() => shiftMonth(1)}
                hitSlop={12}
                style={[styles.monthArrow, (viewYear > Number(todayISO.slice(0, 4)) || (viewYear === Number(todayISO.slice(0, 4)) && viewMonth >= Number(todayISO.slice(5, 7)))) && styles.monthArrowDisabled]}
              >
                <Ionicons name="chevron-forward" size={20} color={colors.faint} />
              </PressableScale>
              {selectedISO !== todayISO ? (
                <PressableScale
                  accessibilityRole="button"
                  accessibilityLabel={t('classlog.history.today')}
                  onPress={goToday}
                  hitSlop={12}
                  style={styles.todayButton}
                >
                  <Text variant="caption" style={styles.todayText}>
                    {t('classlog.history.today')}
                  </Text>
                </PressableScale>
              ) : null}
            </View>
            <View style={styles.weekHead} accessibilityElementsHidden importantForAccessibility="no">
              {([1, 2, 3, 4, 5, 6, 0] as const).map((dow) => (
                <Text key={dow} variant="caption" style={styles.weekHeadText}>
                  {weekdayShort(locale, dow).slice(0, 2)}
                </Text>
              ))}
            </View>
            {grid.map((week, wi) => (
              <View key={wi} style={styles.weekRow}>
                {week.map((cell, ci) => {
                  if (!cell) return <View key={ci} style={styles.cell} />;
                  const active = cell.iso === selectedISO;
                  return (
                    <PressableScale
                      key={ci}
                      accessibilityRole="tab"
                      accessibilityState={{ selected: active }}
                      accessibilityLabel={cell.iso}
                      onPress={() => setSelectedISO(cell.iso)}
                      style={[styles.cell, active && styles.cellActive]}
                    >
                      <Text variant="caption" style={active ? styles.tabTextActive : undefined}>
                        {cell.dateNum}
                      </Text>
                      {dotted.has(cell.iso) ? <View style={[styles.dot, active && styles.dotActive]} /> : <View style={styles.dotIdle} />}
                    </PressableScale>
                  );
                })}
              </View>
            ))}
            <DayProgressCard
              title={selectedISO === todayISO ? t('classlog.progress.today') : t('classlog.progress.day')}
              total={selectedDayProgress.total}
              completed={selectedDayProgress.completed}
              percentage={selectedDayProgress.percentage}
              topicsLabel={t('classlog.progress.topics', { done: selectedDayProgress.completed, total: selectedDayProgress.total })}
            />
            {historyQuery.isPending ? (
              <SkeletonList count={3} label={t('common.loading')} />
            ) : historyQuery.isError && historyQuery.data === undefined ? (
              <Card>
                <ErrorState error={historyQuery.error} onRetry={() => void historyQuery.refetch()} />
              </Card>
            ) : historyGroups.length === 0 ? (
              <Card>
                <EmptyState icon="calendar-outline" title={t('classlog.history.empty')} message="" />
              </Card>
            ) : (
              historyGroups.map((group, i) => (
                <Reveal key={`${group.subject}-${group.className}-${group.section}`} index={i}>
                  <View style={styles.rowCard}>
                    <Text variant="caption" tabular>
                      {group.logs[0]?.time || group.logs[0]?.displayDate}
                    </Text>
                    <Text variant="label" numberOfLines={1}>
                      {group.subject || group.className}
                    </Text>
                    <Text variant="caption" numberOfLines={1}>
                      {[group.className, group.section].filter(Boolean).join(' · ')}
                    </Text>
                    {group.logs.map((entry) => (
                      <View key={entry.id} style={styles.syllabusLines}>
                        <LogSyllabusLines log={entry} />
                        {entry.homework ? (
                          <Text variant="caption" numberOfLines={2}>
                            {t('classlog.history.homework')}: {entry.homework}
                          </Text>
                        ) : null}
                        {entry.notes ? (
                          <Text variant="caption" numberOfLines={2}>
                            {t('classlog.history.remarks')}: {entry.notes}
                          </Text>
                        ) : null}
                        {group.logs.length > 1 ? (
                          <View style={styles.rowFoot}>
                            <Text variant="caption" tabular>
                              {entry.time || entry.displayDate}
                            </Text>
                            <Button label={t('classlog.edit')} variant="secondary" onPress={() => openEdit(entry)} />
                          </View>
                        ) : null}
                      </View>
                    ))}
                    <View style={styles.rowFoot}>
                      <StatusPill status="completed" />
                      {group.logs.length === 1 && group.logs[0] ? (
                        <Button label={t('classlog.edit')} variant="secondary" onPress={() => openEdit(group.logs[0]!)} />
                      ) : null}
                    </View>
                  </View>
                </Reveal>
              ))
            )}
            <SyllabusProgressCard
              title={t('classlog.progress.overall')}
              subjects={progressList}
              emptyMessage={t('classlog.progress.noSyllabusYet')}
              viewLabel={t('classlog.progress.viewSyllabus')}
              onView={() => openSyllabus()}
            />
          </View>
        )}
      </CollapsingScreen>

      <Modal visible={modalOpen} onClose={closeModal} title={adding ? t('classlog.addLog') : editing ? t('classlog.edit') : t('classlog.complete')}>
        {modalInfo ? (
          <View style={styles.modalBody}>
            {adding ? (
              <>
                <Text variant="caption">{t('classlog.modal.pickClassSubject')}</Text>
                <ScrollView
                  ref={targetChipScrollRef}
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.chipRow}
                  onLayout={(event) => {
                    targetChipViewportWidth.current = event.nativeEvent.layout.width;
                    scrollSelectedTargetChip();
                  }}
                >
                  {myTeachingTargets.map((target) => (
                    <ChoiceChip
                      key={target.key}
                      label={target.label}
                      selected={target.key === addTarget?.key}
                      onLayout={(event) => {
                        targetChipLayouts.current.set(target.key, {
                          x: event.nativeEvent.layout.x,
                          width: event.nativeEvent.layout.width,
                        });
                        if (adding && target.key === addTarget?.key) {
                          setTimeout(scrollSelectedTargetChip, 0);
                        }
                      }}
                      onPress={() => {
                        setAddTargetKey(target.key);
                        resetPicker();
                        setTopic('');
                        suggestNext(target);
                      }}
                    />
                  ))}
                </ScrollView>
              </>
            ) : (
              <>
                <Text variant="caption">
                  {t('classlog.modal.class')}: {modalInfo.classLabel}
                </Text>
                <Text variant="caption">
                  {t('classlog.modal.subject')}: {modalInfo.subject}
                </Text>
                <Text variant="caption">
                  {t('classlog.modal.time')}: {modalInfo.time}
                </Text>
              </>
            )}
            {!editing ? (
              modalUnits.length === 0 ? (
                <Text variant="caption">{t('classlog.modal.noSyllabusYet')}</Text>
              ) : (
                <>
                  <Text variant="caption">{t('classlog.modal.pickUnit')}</Text>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
                    {modalUnits.map((unit) => (
                      <ChoiceChip
                        key={unit.id}
                        label={unit.title}
                        selected={unit.id === pickedUnit?.id}
                        onPress={() => {
                          setPickedUnitId(unit.id);
                          setPickedChapterId(null);
                        }}
                      />
                    ))}
                  </ScrollView>
                  {pickedUnit && pickedUnit.chapters.length > 0 ? (
                    <>
                      <Text variant="caption">{t('classlog.modal.pickTopic')}</Text>
                      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
                        {pickedUnit.chapters.map((chapter) => (
                          <ChoiceChip
                            key={chapter.id}
                            label={chapter.title}
                            selected={chapter.id === pickedChapterId}
                            onPress={() => {
                              setPickedChapterId(chapter.id);
                              setTopic(chapter.title);
                            }}
                          />
                        ))}
                      </ScrollView>
                    </>
                  ) : null}
                </>
              )
            ) : null}
            {editing && (editing.unitTitle || editing.chapterTitle) ? (
              <Text variant="caption">
                {t('classlog.modal.savedUnit')}: {editing.unitTitle || '—'}
                {'  ·  '}
                {t('classlog.modal.savedChapter')}: {editing.chapterTitle || '—'}
              </Text>
            ) : null}
            <FieldInput label={t('classlog.modal.topic')} value={topic} onChangeText={setTopic} placeholder={t('classlog.modal.topicPlaceholder')} multiline minHeight={72} />
            {!editing ? (
              <PressableScale
                onPress={() => setTopicDone((v) => !v)}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: topicDone }}
                accessibilityLabel={t('classlog.modal.topicCompleted')}
                style={styles.checkRow}
              >
                <View style={[styles.checkbox, topicDone && styles.checkboxDone]}>
                  {topicDone ? <Ionicons name="checkmark" size={16} color={colors.onAccent} /> : null}
                </View>
                <Text variant="body">{t('classlog.modal.topicCompleted')}</Text>
              </PressableScale>
            ) : null}
            <FieldInput label={t('classlog.modal.homework')} value={homework} onChangeText={setHomework} placeholder={t('classlog.modal.homeworkPlaceholder')} multiline minHeight={56} />
            {!editing ? (
              <View>
                <PressableScale
                  onPress={() => setPublishAsAssignment((v) => !v)}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: publishAsAssignment }}
                  accessibilityLabel={t('classlog.modal.publishHomework')}
                  style={styles.checkRow}
                >
                  <View style={[styles.checkbox, publishAsAssignment && styles.checkboxDone]}>
                    {publishAsAssignment ? <Ionicons name="checkmark" size={16} color={colors.onAccent} /> : null}
                  </View>
                  <Text variant="body">{t('classlog.modal.publishHomework')}</Text>
                </PressableScale>
                <Text variant="caption">
                  {homework.trim().length > 0
                    ? t('classlog.modal.publishHomeworkHint')
                    : t('classlog.modal.publishHomeworkEmptyHint')}
                </Text>
              </View>
            ) : null}
            <FieldInput label={t('classlog.modal.remarks')} value={remarks} onChangeText={setRemarks} placeholder={t('classlog.modal.remarksPlaceholder')} multiline minHeight={64} />
            {formError ? (
              <Text variant="caption" style={styles.formError}>
                {formError}
              </Text>
            ) : null}
            <View style={styles.modalActions}>
              <Button label={t('classlog.modal.cancel')} variant="secondary" onPress={closeModal} disabled={busy} />
              <Button label={busy ? t('classlog.modal.saving') : t('classlog.modal.save')} onPress={submit} loading={busy} disabled={busy} />
            </View>
          </View>
        ) : null}
      </Modal>
    </KeyboardAvoidingView>
  );
}

/** Unit -> Chapter -> Topic lines of a saved log, when the log carries them. */
function LogSyllabusLines({ log }: { log: ClassLogEntry }) {
  const styles = useStyles(createStyles);
  const lines = syllabusLines(log);
  if (!lines) return null;
  return (
    <View style={styles.syllabusLines}>
      {lines.breadcrumb ? (
        <Text variant="caption" numberOfLines={2}>
          {lines.breadcrumb}
          {lines.done && !lines.topic ? ' ✓' : ''}
        </Text>
      ) : null}
      {lines.topic ? (
        <Text variant="caption" numberOfLines={2}>
          {lines.topic}
          {lines.done ? ' ✓' : ''}
        </Text>
      ) : null}
    </View>
  );
}

/** "3 of 4 topics · 75%" card with a progress bar. */
function DayProgressCard({ title, total, completed, percentage, topicsLabel }: { title: string; total: number; completed: number; percentage: number; topicsLabel: string }) {
  const styles = useStyles(createStyles);
  if (total === 0) return null;
  return (
    <Card>
      <View style={styles.progressHead}>
        <Text variant="label" numberOfLines={1}>
          {title}
        </Text>
        <Text variant="label" tabular>
          {percentage}%
        </Text>
      </View>
      <View accessible accessibilityRole="progressbar" style={styles.progressTrack}>
        <View style={[styles.progressFill, { width: `${percentage}%` }]} />
      </View>
      <Text variant="caption" tabular>
        {topicsLabel} · {completed}/{total}
      </Text>
    </Card>
  );
}

/** Own-scope setup: syllabus per subject + students per class-teacher section. */
function SetupChecklistCard({ setup }: { setup: ReturnType<typeof setupChecklist> }) {
  const styles = useStyles(createStyles);
  const t = useT();
  const { colors } = useTheme();
  if (setup.items.length === 0) return null;
  return (
    <Card>
      <View style={styles.progressHead}>
        <Text variant="label">{t('classlog.setup.title')}</Text>
        <Text variant="label" tabular>
          {t('classlog.setup.ready', { percent: setup.percentage })}
        </Text>
      </View>
      <View accessible accessibilityRole="progressbar" style={styles.progressTrack}>
        <View style={[styles.progressFill, { width: `${setup.percentage}%` }]} />
      </View>
      {setup.items.map((item) => (
        <View key={item.key} style={styles.checkRow}>
          <Ionicons
            name={item.done ? 'checkmark-circle' : 'ellipse-outline'}
            size={18}
            color={item.done ? colors.goodDot : colors.faint}
          />
          <Text variant="caption">
            {item.key.startsWith('syllabus-')
              ? t('classlog.setup.syllabus', { label: item.label })
              : t('classlog.setup.students', { label: item.label })}
          </Text>
        </View>
      ))}
    </Card>
  );
}

/** Per assigned class/section/subject: percent, current unit, last and next topic. */
function SyllabusProgressCard({ title, subjects, emptyMessage, viewLabel, onView }: { title: string; subjects: TargetProgress[]; emptyMessage: string; viewLabel: string; onView: () => void }) {
  const styles = useStyles(createStyles);
  const t = useT();
  return (
    <Card>
      <View style={styles.progressHead}>
        <Text variant="label" numberOfLines={1}>
          {title}
        </Text>
        <PressableScale onPress={onView} accessibilityRole="button" accessibilityLabel={viewLabel} hitSlop={8}>
          <Text variant="caption" style={styles.viewLink}>
            {viewLabel}
          </Text>
        </PressableScale>
      </View>
      {subjects.length === 0 ? (
        <Text variant="caption">{emptyMessage}</Text>
      ) : (
        subjects.map((s) => (
          <View key={s.key} style={styles.subjectBar}>
            <View style={styles.progressHead}>
              <Text variant="caption" numberOfLines={1} style={styles.subjectName}>
                {s.label}
              </Text>
              {s.percentage !== null ? (
                <Text variant="caption" tabular>
                  {s.percentage}% · {s.completed}/{s.total}
                </Text>
              ) : null}
            </View>
            {s.percentage !== null ? (
              <>
                <View accessible accessibilityRole="progressbar" style={styles.progressTrack}>
                  <View style={[styles.progressFill, { width: `${s.percentage}%` }]} />
                </View>
                {s.currentUnit ? <Text variant="caption">{t('classlog.progress.currentUnit', { unit: s.currentUnit })}</Text> : null}
                {s.lastTopic ? <Text variant="caption">{t('classlog.progress.lastTopic', { topic: s.lastTopic })}</Text> : null}
                <Text variant="caption">
                  {s.nextTopic ? t('classlog.progress.nextTopic', { topic: s.nextTopic }) : t('classlog.progress.allDone')}
                </Text>
              </>
            ) : (
              <Text variant="caption">{emptyMessage}</Text>
            )}
          </View>
        ))
      )}
    </Card>
  );
}

function StatusPill({ status }: { status: 'completed' | 'pending' | 'upcoming' | 'not-conducted' }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const label =
    status === 'completed'
      ? t('classlog.state.completed')
      : status === 'pending'
        ? t('classlog.state.pending')
        : status === 'upcoming'
          ? t('classlog.state.upcoming')
          : t('classlog.state.notConducted');
  return (
    <View style={[styles.pill, styles[`pill_${status}`]]}>
      <Text variant="caption" style={styles.pillText}>
        {label}
      </Text>
    </View>
  );
}

const createStyles = ({ colors, shadow }: Theme) =>
  StyleSheet.create({
    flex: { flex: 1 },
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
    rowCard: { gap: 6, padding: spacing.md + 2, backgroundColor: colors.card, borderRadius: radius.card, ...shadow.card },
    rowFoot: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm, marginTop: spacing.xs },
    pill: { paddingHorizontal: spacing.sm, paddingVertical: 2, borderRadius: radius.full },
    pill_completed: { backgroundColor: colors.goodBg },
    pill_pending: { backgroundColor: colors.warnBg },
    pill_upcoming: { backgroundColor: colors.accentTint },
    'pill_not-conducted': { backgroundColor: colors.divider },
    pillText: { ...fonts.semibold, fontSize: 11 },
    monthHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.md },
    monthArrow: { minHeight: 44, minWidth: 44, alignItems: 'center', justifyContent: 'center' },
    monthArrowDisabled: { opacity: 0.35 },
    auxError: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingHorizontal: spacing.md, paddingVertical: spacing.sm, borderRadius: radius.md, backgroundColor: colors.badBg },
    auxErrorText: { flex: 1, color: colors.badFg },
    todayButton: { paddingHorizontal: spacing.md, paddingVertical: spacing.sm, borderRadius: radius.full, backgroundColor: colors.card, ...shadow.card },
    todayText: { ...fonts.semibold, fontSize: 12 },
    weekHead: { flexDirection: 'row' },
    weekHeadText: { flex: 1, textAlign: 'center', ...fonts.semibold, fontSize: 11, color: colors.muted },
    weekRow: { flexDirection: 'row', gap: spacing.sm },
    cell: {
      flex: 1,
      aspectRatio: 1,
      alignItems: 'center',
      justifyContent: 'center',
      gap: 3,
      borderRadius: radius.md,
      backgroundColor: colors.card,
      ...shadow.card,
    },
    cellActive: { backgroundColor: colors.accent },
    dot: { width: 5, height: 5, borderRadius: 3, backgroundColor: colors.accentInk },
    dotActive: { backgroundColor: colors.onAccent },
    dotIdle: { width: 5, height: 5 },
    modalBody: { gap: spacing.md },
    chipRow: { gap: 8, paddingRight: 8 },
    modalActions: { flexDirection: 'row', gap: spacing.sm, justifyContent: 'flex-end' },
    formError: { ...fonts.semibold, color: colors.badFg },
    syllabusLines: { gap: 2 },
    progressHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
    progressTrack: { height: 8, borderRadius: 4, backgroundColor: colors.divider, overflow: 'hidden', marginVertical: spacing.xs },
    progressFill: { height: '100%', borderRadius: 4, backgroundColor: colors.goodDot },
    viewLink: { ...fonts.semibold, color: colors.accentInk },
    subjectBar: { gap: 2, marginTop: spacing.sm },
    subjectName: { flex: 1, ...fonts.semibold },
    checkRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 44 },
    checkbox: { width: 24, height: 24, borderRadius: 7, borderWidth: 1.5, borderColor: colors.border, backgroundColor: colors.card, alignItems: 'center', justifyContent: 'center' },
    checkboxDone: { backgroundColor: colors.accent, borderColor: colors.accent },
  });

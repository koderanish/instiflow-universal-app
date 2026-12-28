import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { KeyboardAvoidingView, Platform, StyleSheet, View } from 'react-native';

import { useSubmitLock } from '@shared/hooks/use-submit-lock';
import { CollapsingScreen } from '@teacher/components/collapsing-screen';
import { BackButton } from '@teacher/components/ui/app-header';
import { Button } from '@teacher/components/ui/button';
import { Card } from '@teacher/components/ui/card';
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
  effectiveProgress,
  groupLogsBySubject,
  logForSlot,
  monthGrid,
  monthRange,
  progressPercent,
  syllabusLines,
  taughtChapters,
  type DayLogRow,
} from '@teacher/features/class-log/day-log';
import { useSaveAssignment } from '@teacher/features/assignments/hooks';
import { useSaveDailyLog, useUpdateDailyLog, useClassLogs } from '@teacher/features/class-log/hooks';
import { useClasses } from '@teacher/features/dashboard/hooks';
import { assignedTargets, teachingTargets } from '@teacher/features/classes/roles';
import { usePeriods, useTimetable } from '@teacher/features/schedule/hooks';
import { useSyllabus } from '@teacher/features/syllabus/hooks';
import { buildDayPeriods, displayTime, findClassForSlot, weekdayKey } from '@teacher/features/today/plan';
import { useNow } from '@teacher/features/today/use-now';
import { monthName, useLocale, useT, weekdayShort } from '@teacher/i18n';
import { PressableScale } from '@teacher/motion/pressable-scale';
import { Reveal } from '@teacher/motion/reveal';
import { nowIST, todayIST } from '@teacher/utils/date-ist';
import { fonts, radius, spacing, useStyles, useTheme, type Theme } from '@teacher/theme';
import type { ClassLogEntry, SyllabusUnit } from '@teacher/types/models';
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
  const syllabusQuery = useSyllabus();
  const classesQuery = useClasses();

  const params = useLocalSearchParams<{ view?: string }>();
  // Deep-link support: classes/[id] links here with view=history.
  // The initializer runs once, so later param changes never yank the tab.
  const [tab, setTab] = useState<Tab>(params.view === 'history' ? 'history' : 'today');
  const [selectedISO, setSelectedISO] = useState<string>(todayISO);
  const [viewYear, setViewYear] = useState<number>(Number(todayISO.slice(0, 4)));
  const [viewMonth, setViewMonth] = useState<number>(Number(todayISO.slice(5, 7)));
  const month = useMemo(() => monthRange(viewYear, viewMonth), [viewYear, viewMonth]);
  const historyQuery = useClassLogs(month.from, month.to, 500, tab === 'history');
  const [completing, setCompleting] = useState<DayLogRow | null>(null);
  const [editing, setEditing] = useState<ClassLogEntry | null>(null);
  const [topic, setTopic] = useState('');
  const [topicDone, setTopicDone] = useState(true);
  const [homework, setHomework] = useState('');
  const [publishAsAssignment, setPublishAsAssignment] = useState(false);
  const [remarks, setRemarks] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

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

  // Coverage evidence from every loaded log: the same rule behind the
  // Syllabus screen ticks, so preview bars can never disagree with it.
  const evidence = useMemo(() => taughtChapters([...logs, ...historyLogs]), [logs, historyLogs]);

  // Per-subject syllabus progress, scoped to the selected day's subjects when known.
  const historySubjects = useMemo(
    () => subjectsForEntries(syllabusUnits, historyEntries, evidence),
    [syllabusUnits, historyEntries, evidence]
  );
  const todaySubjects = useMemo(() => subjectsForRows(syllabusUnits, rows, evidence), [syllabusUnits, rows, evidence]);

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

  const openComplete = (row: DayLogRow) => {
    setEditing(null);
    setTopic(row.log?.topic ?? '');
    setTopicDone(true);
    setHomework(row.log?.homework ?? '');
    setPublishAsAssignment(false);
    setRemarks(row.log?.notes ?? '');
    setFormError(null);
    setCompleting(row);
  };

  const openEdit = (entry: ClassLogEntry) => {
    setCompleting(null);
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
    setEditing(null);
    setFormError(null);
  };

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
    if (!completing) return;
    if (topic.trim() === '') {
      setFormError(t('classlog.modal.topicRequired'));
      return;
    }
    // Easy flow: the teacher just types what was taught. Structured
    // ticks (Unit/Chapter) happen from the Syllabus screen instead.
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
          unitTitle: '',
          chapterTitle: '',
          topic: trimmedTopic,
          completedTopics: topicDone ? [trimmedTopic] : [],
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

  const modalTitle = editing ?? completing;
  const modalInfo = editing
    ? { classLabel: `${editing.className}${editing.section ? ` · ${editing.section}` : ''}`, subject: editing.subject, time: editing.time || editing.date }
    : completing
      ? { classLabel: completing.classLabel, subject: completing.subject, time: `${displayTime(completing.startTime)} - ${displayTime(completing.endTime)}` }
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
      timetableQuery.refetch(),
      periodsQuery.refetch(),
      todayLogsQuery.refetch(),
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

        {tab === 'today' ? (
          loading ? (
            <SkeletonList count={4} label={t('common.loading')} />
          ) : failed ? (
            <Card>
              <ErrorState error={timetableQuery.error ?? periodsQuery.error ?? todayLogsQuery.error} onRetry={refetchAll} />
            </Card>
          ) : rows.length === 0 ? (
            <Card>
              <EmptyState
                icon="calendar-outline"
                title={t('classlog.noClasses')}
                message={t('classlog.noClassesHint')}
                actionLabel={t('classlog.viewSchedule')}
                onAction={() => router.push('/teacher/(app)/(tabs)/schedule')}
              />
            </Card>
          ) : (
            <View style={styles.list}>
              <Text variant="caption">
                {t('classlog.summary', { total: summary.total, completed: summary.completed, pending: summary.pending, upcoming: summary.upcoming })}
              </Text>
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
                subjects={todaySubjects}
                emptyMessage={t('classlog.progress.noSyllabus')}
                viewLabel={t('classlog.progress.viewSyllabus')}
                onView={() => openSyllabus(rows[0]?.classLabel)}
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
                onPress={() => shiftMonth(1)}
                hitSlop={12}
                style={styles.monthArrow}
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
              subjects={historySubjects}
              emptyMessage={t('classlog.progress.noSyllabus')}
              viewLabel={t('classlog.progress.viewSyllabus')}
              onView={() => openSyllabus(historyEntries[0] ? `${historyEntries[0].className}${historyEntries[0].section ? ` · ${historyEntries[0].section}` : ''}` : undefined)}
            />
          </View>
        )}
      </CollapsingScreen>

      <Modal visible={modalTitle !== null} onClose={closeModal} title={t('classlog.complete')}>
        {modalInfo ? (
          <View style={styles.modalBody}>
            <Text variant="caption">
              {t('classlog.modal.class')}: {modalInfo.classLabel}
            </Text>
            <Text variant="caption">
              {t('classlog.modal.subject')}: {modalInfo.subject}
            </Text>
            <Text variant="caption">
              {t('classlog.modal.time')}: {modalInfo.time}
            </Text>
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
            {!editing && homework.trim().length > 0 ? (
              <PressableScale
                onPress={() => setPublishAsAssignment((v) => !v)}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: publishAsAssignment }}
                accessibilityLabel="Also publish as Assignment"
                style={styles.checkRow}
              >
                <View style={[styles.checkbox, publishAsAssignment && styles.checkboxDone]}>
                  {publishAsAssignment ? <Ionicons name="checkmark" size={16} color={colors.onAccent} /> : null}
                </View>
                <Text variant="body">Also publish as Assignment</Text>
              </PressableScale>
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

export interface SubjectProgress {
  name: string;
  total: number;
  completed: number;
  percentage: number;
}

/** Per-subject syllabus progress for the given log entries' subjects (all subjects when entries are empty). */
function subjectsForEntries(
  units: readonly SyllabusUnit[],
  entries: readonly ClassLogEntry[],
  evidence: ReadonlySet<string> = new Set()
): SubjectProgress[] {
  const names = Array.from(new Set(entries.map((e) => e.subject).filter(Boolean)));
  return subjectsForNames(units, names.length > 0 ? names : null, evidence);
}

/** Per-subject syllabus progress for the given timetable rows' subjects. */
function subjectsForRows(
  units: readonly SyllabusUnit[],
  rows: readonly DayLogRow[],
  evidence: ReadonlySet<string> = new Set()
): SubjectProgress[] {
  const names = Array.from(new Set(rows.map((r) => r.subject).filter(Boolean)));
  return subjectsForNames(units, names.length > 0 ? names : null, evidence);
}

function subjectsForNames(
  units: readonly SyllabusUnit[],
  names: readonly string[] | null,
  evidence: ReadonlySet<string> = new Set()
): SubjectProgress[] {
  const norm = (v: string) => v.trim().toLowerCase();
  const groups = new Map<string, SyllabusUnit[]>();
  for (const u of units) {
    const name = (u.subjectName ?? '').trim();
    if (!name) continue;
    if (names && !names.some((n) => norm(n) === norm(name))) continue;
    groups.set(name, [...(groups.get(name) ?? []), u]);
  }
  // Every requested subject appears, even without syllabus units, so the
  // teacher sees all of today's subjects instead of a silent subset.
  if (names) {
    for (const n of names) {
      if (!Array.from(groups.keys()).some((g) => norm(g) === norm(n))) groups.set(n.trim(), []);
    }
  }
  return Array.from(groups.entries()).map(([name, subjectUnits]) => ({ name, ...effectiveProgress(subjectUnits, evidence) }));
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

/** Compact per-subject syllabus bars with a link to the full syllabus screen. */
function SyllabusProgressCard({ title, subjects, emptyMessage, viewLabel, onView }: { title: string; subjects: SubjectProgress[]; emptyMessage: string; viewLabel: string; onView: () => void }) {
  const styles = useStyles(createStyles);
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
        subjects.slice(0, 6).map((s) => (
          <View key={s.name} style={styles.subjectBar}>
            <View style={styles.progressHead}>
              <Text variant="caption" numberOfLines={1} style={styles.subjectName}>
                {s.name}
              </Text>
              {s.total > 0 ? (
                <Text variant="caption" tabular>
                  {s.percentage}% · {s.completed}/{s.total}
                </Text>
              ) : null}
            </View>
            {s.total > 0 ? (
              <View accessible accessibilityRole="progressbar" style={styles.progressTrack}>
                <View style={[styles.progressFill, { width: `${s.percentage}%` }]} />
              </View>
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

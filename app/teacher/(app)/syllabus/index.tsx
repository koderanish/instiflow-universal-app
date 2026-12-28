import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, TextInput, View } from 'react-native';

import { useSubmitLock } from '@shared/hooks/use-submit-lock';
import { CollapsingScreen } from '@teacher/components/collapsing-screen';
import { BackButton } from '@teacher/components/ui/app-header';
import { Button } from '@teacher/components/ui/button';
import { Card } from '@teacher/components/ui/card';
import { ChoiceChip } from '@teacher/components/ui/choice-chip';
import { ErrorState } from '@teacher/components/ui/error-state';
import { LoadingState } from '@teacher/components/ui/loading-state';
import { Modal } from '@teacher/components/ui/modal';
import { Text } from '@teacher/components/ui/text';
import { FieldInput } from '@teacher/components/form/field-input';
import { syllabusChapterKey, taughtChapters } from '@teacher/features/class-log/day-log';
import { useClassLogs, useSaveDailyLog } from '@teacher/features/class-log/hooks';
import { usePeriods, useTimetable } from '@teacher/features/schedule/hooks';
import { useSyllabus } from '@teacher/features/syllabus/hooks';
import { useClasses } from '@teacher/features/dashboard/hooks';
import { teachingTargets, type AssignedTarget } from '@teacher/features/classes/roles';
import { buildDayPeriods, displayTime, weekdayKey } from '@teacher/features/today/plan';
import { useNow } from '@teacher/features/today/use-now';
import { useT } from '@teacher/i18n';
import { PressableScale } from '@teacher/motion/pressable-scale';
import { Reveal } from '@teacher/motion/reveal';
import { fonts, radius, spacing, useStyles, useTheme, type Theme } from '@teacher/theme';
import { nowIST, todayIST } from '@teacher/utils/date-ist';
import type { SyllabusChapter, SyllabusUnit } from '@teacher/types/models';

type FilterMode = 'all' | 'pending' | 'completed';

const FILTER_MODES: FilterMode[] = ['all', 'pending', 'completed'];

function isChapterDone(chapter: SyllabusChapter) {
  return (chapter.status ?? '').toLowerCase() === 'completed';
}

function unitStats(unit: SyllabusUnit, isDone: (chapter: SyllabusChapter) => boolean = isChapterDone) {
  const total = unit.chapters.length;
  const completed = unit.chapters.filter(isDone).length;
  const percentage = total > 0 ? Math.round((completed / total) * 100) : 0;
  return { total, completed, percentage };
}

/**
 * Syllabus — reference SyllabusScreen, wired to the real InstiFlow curriculum
 * store (GET /api/syllabus). The backend nests chapters directly under units,
 * so a chapter is the checkable leaf row where the reference showed "topics".
 */
export default function SyllabusScreen() {
  const router = useRouter();
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const params = useLocalSearchParams<{ class?: string }>();
  const defaultSubject = t('syllabus.defaultSubject');

  const syllabusQuery = useSyllabus();
  const classesQuery = useClasses();
  const targets = useMemo(() => teachingTargets(classesQuery.data ?? []), [classesQuery.data]);
  const units = useMemo(() => syllabusQuery.data ?? [], [syllabusQuery.data]);
  const timetableQuery = useTimetable();
  const periodsQuery = usePeriods();
  const now = useNow();

  // Evidence: chapters this teacher has taught and logged as completed.
  // Ticks derive from these class logs (source of truth), not only the
  // stored syllabus status — logging a class ticks its chapter here.
  const logsQuery = useClassLogs();
  const taught = useMemo(() => taughtChapters(logsQuery.data ?? []), [logsQuery.data]);
  const isTaught = useCallback(
    (unit: SyllabusUnit, chapter: SyllabusChapter): boolean =>
      isChapterDone(chapter) ||
      taught.has(syllabusChapterKey(unit.subjectName, unit.className, unit.title, chapter.title) ?? ''),
    [taught]
  );

  const [selectedTargetKey, setSelectedTargetKey] = useState<string | null>(null);
  const [activeSubject, setActiveSubject] = useState<string | null>(null);
  const [expandedUnits, setExpandedUnits] = useState<Record<string, boolean>>({});
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<FilterMode>('all');

  // "Mark taught" sheet: tapping an unticked chapter logs it as taught today
  // (with optional remarks), which ticks it via the log evidence.
  const [marking, setMarking] = useState<{ unit: SyllabusUnit; chapter: SyllabusChapter } | null>(null);
  const [markTopic, setMarkTopic] = useState('');
  const [markRemarks, setMarkRemarks] = useState('');
  const [markError, setMarkError] = useState<string | null>(null);
  const saveMark = useSaveDailyLog();
  const submitLock = useSubmitLock();
  const [refreshing, setRefreshing] = useState(false);

  const openMark = (unit: SyllabusUnit, chapter: SyllabusChapter) => {
    setMarkTopic(chapter.title);
    setMarkRemarks('');
    setMarkError(null);
    setMarking({ unit, chapter });
  };

  const closeMark = () => {
    if (saveMark.isPending) return;
    setMarking(null);
    setMarkError(null);
  };

  const submitMark = (subjectName: string, classKey: string) => {
    if (!marking || saveMark.isPending) return;
    const trimmed = markTopic.trim();
    if (trimmed === '') {
      setMarkError(t('classlog.modal.topicRequired'));
      return;
    }
    const [className, ...sectionParts] = classKey.split(' · ');
    const normText = (v: string | null | undefined) => (v ?? '').trim().toLowerCase();
    const ist = nowIST(now);
    const istWallClock = new Date(ist.year, ist.month - 1, ist.day, ist.hour, ist.minute);
    const todayISO = todayIST(now);
    // Same rule as the class log: subject + class come from the timetable.
    // Fill the period's time and section so syllabus-tapped logs look
    // identical to timetable-completed ones in History.
    const dayPeriods = buildDayPeriods(timetableQuery.data ?? [], periodsQuery.data ?? [], weekdayKey(istWallClock), classesQuery.data === undefined ? undefined : targets);
    const slotPeriod = dayPeriods.find(
      (p) => normText(p.slot.subject) === normText(subjectName) && normText(p.slot.classLevel) === normText(className ?? '')
    );
    const section = sectionParts.join(' · ') || slotPeriod?.slot.section || '';
    // One period = one card: the same chapter logged twice a day stays a
    // single History entry — block the duplicate, edit from History instead.
    const already = (logsQuery.data ?? []).some(
      (l) =>
        l.date.slice(0, 10) === todayISO &&
        normText(l.subject) === normText(subjectName) &&
        normText(l.className) === normText(className ?? '') &&
        normText(l.section) === normText(section) &&
        normText(l.unitTitle) === normText(marking.unit.title) &&
        normText(l.chapterTitle) === normText(marking.chapter.title)
    );
    if (already) {
      setMarkError(t('classlog.modal.alreadyLogged'));
      return;
    }
    if (!submitLock.acquire()) return;
    saveMark.mutate(
      {
        entry: {
          date: todayISO,
          time: slotPeriod ? `${displayTime(slotPeriod.startTime)} - ${displayTime(slotPeriod.endTime)}` : '',
          className: className ?? classKey,
          section,
          subject: subjectName,
          timetableSlotId: null,
          homework: '',
          unitTitle: marking.unit.title,
          chapterTitle: marking.chapter.title,
          topic: trimmed,
          completedTopics: [trimmed],
          topicProgress: 100,
          notes: markRemarks.trim(),
        },
      },
      {
        onSuccess: () => closeMark(),
        onError: () => setMarkError(t('classlog.modal.failed')),
        onSettled: () => {
          submitLock.release();
        },
      }
    );
  };

  const norm = (value: string | null | undefined) => String(value ?? '').trim().replace(/\s+/g, ' ').toLowerCase();
  const paramTarget = targets.find((target) => {
    if (!params.class) return false;
    const wanted = norm(params.class);
    return [target.label, `${target.className}${target.sectionName ? ` · ${target.sectionName}` : ''}`, `${target.className}${target.sectionName ? ` ${target.sectionName}` : ''}`, target.className]
      .some((label) => norm(label) === wanted);
  });
  const activeTarget: AssignedTarget | null =
    targets.find((target) => target.key === selectedTargetKey) ?? paramTarget ?? targets[0] ?? null;
  const activeClassKey = activeTarget
    ? `${activeTarget.className}${activeTarget.sectionName ? ` · ${activeTarget.sectionName}` : ''}`
    : null;

  // Units for the selected assigned target only. Legacy/curriculum rows may
  // omit section (class-wide syllabus) or class/subject labels; those are
  // shown under the assigned target because the backend scopes the read.
  const classUnits = useMemo(() => {
    if (!activeTarget) return [];
    return units.filter((unit) => {
      const classMatches = !norm(unit.className) || norm(unit.className) === norm(activeTarget.className);
      const sectionMatches = !norm(unit.section) || !activeTarget.sectionName || norm(unit.section) === norm(activeTarget.sectionName);
      const subjectMatches = !norm(unit.subjectName) || !activeTarget.subjectName || norm(unit.subjectName) === norm(activeTarget.subjectName);
      return classMatches && sectionMatches && subjectMatches;
    }).map((unit) => ({
      ...unit,
      className: unit.className ?? activeTarget.className,
      section: unit.section ?? activeTarget.sectionName,
      subjectName: unit.subjectName ?? activeTarget.subjectName,
    }));
  }, [units, activeTarget]);

  const subjects = useMemo(() => {
    const map = new Map<string, SyllabusUnit[]>();
    classUnits.forEach((unit) => {
      const name = unit.subjectName ?? defaultSubject;
      map.set(name, [...(map.get(name) ?? []), unit]);
    });
    return Array.from(map.entries()).map(([name, subjectUnits]) => {
      const total = subjectUnits.reduce((sum, u) => sum + u.chapters.length, 0);
      const completed = subjectUnits.reduce(
        (sum, u) => sum + u.chapters.filter((c) => isTaught(u, c)).length,
        0,
      );
      return {
        name,
        units: subjectUnits,
        total,
        completed,
        percentage: total > 0 ? Math.round((completed / total) * 100) : 0,
      };
    });
  }, [classUnits, defaultSubject, isTaught]);

  const activeSubjectName = activeTarget?.subjectName ?? activeSubject ?? subjects[0]?.name ?? null;
  const currentSubject = subjects.find((subject) => subject.name === activeSubjectName) ?? null;

  const visibleUnits = useMemo(() => {
    if (!currentSubject) return [];
    const query = search.trim().toLowerCase();
    return currentSubject.units
      .map((unit) => {
        const matchesUnit = unit.title.toLowerCase().includes(query);
        const chapters = unit.chapters.filter((chapter) => {
          const matchesText = matchesUnit || chapter.title.toLowerCase().includes(query);
          if (!matchesText) return false;
          if (filter === 'pending') return !isTaught(unit, chapter);
          if (filter === 'completed') return isTaught(unit, chapter);
          return true;
        });
        return { ...unit, chapters };
      })
      .filter((unit) => (query ? unit.chapters.length > 0 : true));
  }, [currentSubject, search, filter, isTaught]);

  const filterLabel: Record<FilterMode, string> = {
    all: t('syllabus.filterAll'),
    pending: t('syllabus.filterPending'),
    completed: t('syllabus.filterDone'),
  };

  const onRefresh = async () => {
    setRefreshing(true);
    try {
      await Promise.allSettled([
        syllabusQuery.refetch(),
        classesQuery.refetch(),
        logsQuery.refetch(),
        timetableQuery.refetch(),
        periodsQuery.refetch(),
      ]);
    } finally {
      setRefreshing(false);
    }
  };

  return (
    <>
    <CollapsingScreen
      title={t('syllabus.title')}
      leading={<BackButton onBack={() => (router.canGoBack() ? router.back() : router.replace('/teacher/(app)/(tabs)'))} />}
      refreshing={refreshing}
      onRefresh={() => void onRefresh()}
    >
      {/* Class and section */}
      <Reveal index={0} style={styles.filters}>
        <Text variant="caption" style={styles.fieldLabel}>
          {t('syllabus.pickClass')}
        </Text>
        {classesQuery.isPending ? (
          <Text variant="caption">{t('common.loading')}</Text>
        ) : targets.length > 0 ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
            {targets.map((target) => (
              <ChoiceChip
                key={target.key}
                label={target.label}
                selected={target.key === activeTarget?.key}
                onPress={() => {
                  setSelectedTargetKey(target.key);
                  setActiveSubject(target.subjectName);
                }}
              />
            ))}
          </ScrollView>
        ) : (
          <Text variant="caption">{t('syllabus.noClasses')}</Text>
        )}

        {subjects.length > 1 ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
            {subjects.map((subject) => (
              <ChoiceChip
                key={subject.name}
                label={`${subject.name} · ${subject.percentage}%`}
                selected={subject.name === activeSubjectName}
                onPress={() => {
                  setActiveSubject(subject.name);
                  setSearch('');
                }}
              />
            ))}
          </ScrollView>
        ) : null}
      </Reveal>

      {syllabusQuery.isPending || classesQuery.isPending ? (
        <LoadingState />
      ) : (syllabusQuery.isError && syllabusQuery.data === undefined) || (classesQuery.isError && classesQuery.data === undefined) ? (
        <ErrorState error={syllabusQuery.error ?? classesQuery.error} onRetry={() => void onRefresh()} />
      ) : currentSubject ? (
        <>
          {/* Overview */}
          <Reveal index={1}>
            <Card hero>
              <View style={styles.overviewTop}>
                <View style={styles.overviewNames}>
                  <Text numberOfLines={1} style={styles.overviewTeacher}>
                    {currentSubject.name}
                  </Text>
                  <Text variant="caption" numberOfLines={1} tabular>
                    {t('syllabus.progress', { done: currentSubject.completed, total: currentSubject.total })}
                  </Text>
                </View>
                <Text tabular style={styles.overviewPct}>
                  {currentSubject.percentage}%
                </Text>
              </View>

              <View
                accessible
                accessibilityRole="progressbar"
                accessibilityLabel={t('syllabus.progress', { done: currentSubject.completed, total: currentSubject.total })}
                style={styles.progressTrack}
              >
                <View style={[styles.progressFill, { width: `${currentSubject.percentage}%` }]} />
              </View>
              <Text variant="caption" style={styles.taughtNote}>
                {t('syllabus.taughtNote')}
              </Text>

              <View style={styles.searchWrap}>
                <Ionicons name="search" size={18} color={colors.faint} />
                <TextInput
                  value={search}
                  onChangeText={setSearch}
                  placeholder={t('syllabus.searchPlaceholder')}
                  placeholderTextColor={colors.faint}
                  selectionColor={colors.accent}
                  style={styles.searchInput}
                  accessibilityLabel={t('syllabus.searchA11y')}
                />
                {search.length > 0 ? (
                  <PressableScale onPress={() => setSearch('')} accessibilityRole="button" accessibilityLabel={t('syllabus.clearSearch')} hitSlop={10} haptic={false}>
                    <Ionicons name="close-circle" size={18} color={colors.faint} />
                  </PressableScale>
                ) : null}
              </View>

              <View style={styles.filterRow}>
                {FILTER_MODES.map((mode) => (
                  <ChoiceChip key={mode} label={filterLabel[mode]} selected={filter === mode} onPress={() => setFilter(mode)} />
                ))}
              </View>
            </Card>
          </Reveal>

          {/* Units and chapters */}
          <View style={styles.unitList}>
            {visibleUnits.map((unit, index) => {
              const stats = unitStats(unit, (c) => isTaught(unit, c));
              const isExpanded = expandedUnits[unit.id] ?? true;
              return (
                <Reveal key={unit.id} index={Math.min(index + 2, 8)}>
                  <View style={styles.unitCard}>
                    <PressableScale
                      scaleTo={0.985}
                      style={styles.unitHeader}
                      accessibilityRole="button"
                      accessibilityState={{ expanded: isExpanded }}
                      onPress={() => setExpandedUnits((prev) => ({ ...prev, [unit.id]: !isExpanded }))}
                    >
                      <View style={styles.unitDot} />
                      <Text numberOfLines={2} style={styles.unitTitle}>
                        {unit.title}
                      </Text>
                      <Text variant="caption" tabular style={styles.unitFraction}>
                        {t('syllabus.unitProgress', { done: stats.completed, total: stats.total })}
                      </Text>
                      <Ionicons name={isExpanded ? 'chevron-up' : 'chevron-down'} size={18} color={colors.faint} />
                    </PressableScale>

                    {isExpanded ? (
                      <View style={styles.chapterList}>
                        {unit.chapters.map((chapter) => {
                          const done = isTaught(unit, chapter);
                          if (done) {
                            return (
                              <View
                                key={chapter.id}
                                accessible
                                accessibilityLabel={`${chapter.title}, ${t('syllabus.chapterDone')}`}
                                style={styles.chapterRow}
                              >
                                <View style={[styles.checkbox, styles.checkboxDone]}>
                                  <Ionicons name="checkmark" size={14} color={colors.onAccent} />
                                </View>
                                <Text style={[styles.chapterTitle, styles.chapterTitleDone]}>{chapter.title}</Text>
                              </View>
                            );
                          }
                          return (
                            <PressableScale
                              key={chapter.id}
                              scaleTo={0.985}
                              style={styles.chapterRow}
                              accessibilityRole="checkbox"
                              accessibilityState={{ checked: false }}
                              accessibilityLabel={`${chapter.title}, ${t('syllabus.chapterPending')}. ${t('syllabus.markTaughtHint')}`}
                              onPress={() => openMark(unit, chapter)}
                            >
                              <View style={styles.checkbox} />
                              <Text style={styles.chapterTitle}>{chapter.title}</Text>
                            </PressableScale>
                          );
                        })}
                        {unit.chapters.length === 0 ? (
                          <Text variant="caption" style={styles.hint}>
                            {t('syllabus.noChapters')}
                          </Text>
                        ) : null}
                      </View>
                    ) : null}
                  </View>
                </Reveal>
              );
            })}

            {visibleUnits.length === 0 ? (
              <Card>
                <View style={styles.emptyCard}>
                  <Ionicons name="book-outline" size={28} color={colors.faint} />
                  <Text variant="title" style={styles.centered}>
                    {t('syllabus.emptyTitle')}
                  </Text>
                  <Text variant="caption" style={styles.centered}>
                    {units.length === 0 ? t('syllabus.emptyNone') : t('syllabus.emptyFilter')}
                  </Text>
                </View>
              </Card>
            ) : null}
          </View>
        </>
      ) : (
        <Card>
          <View style={styles.emptyCard}>
            <Ionicons name="school-outline" size={28} color={colors.faint} />
            <Text variant="title" style={styles.centered}>
              {t('syllabus.noSyllabusTitle')}
            </Text>
            <Text variant="caption" style={styles.centered}>
              {t('syllabus.noSyllabusMessage')}
            </Text>
          </View>
        </Card>
      )}
    </CollapsingScreen>

      <Modal visible={marking !== null} onClose={closeMark} title={t('syllabus.markTaught')}>
        {marking && currentSubject ? (
          <View style={styles.sheetBody}>
            <Text variant="caption">
              {currentSubject.name}
              {activeClassKey ? ` · ${activeClassKey}` : ''}
            </Text>
            <Text variant="caption">
              {marking.unit.title} → {marking.chapter.title}
            </Text>
            <FieldInput label={t('classlog.modal.topic')} value={markTopic} onChangeText={setMarkTopic} placeholder={t('classlog.modal.topicPlaceholder')} multiline minHeight={72} />
            <FieldInput label={t('classlog.modal.remarks')} value={markRemarks} onChangeText={setMarkRemarks} placeholder={t('classlog.modal.remarksPlaceholder')} multiline minHeight={64} />
            {markError ? (
              <Text variant="caption" style={styles.formError}>
                {markError}
              </Text>
            ) : null}
            <View style={styles.sheetActions}>
              <Button label={t('classlog.modal.cancel')} variant="secondary" onPress={closeMark} disabled={saveMark.isPending} />
              <Button
                label={saveMark.isPending ? t('classlog.modal.saving') : t('classlog.modal.save')}
                onPress={() => submitMark(currentSubject.name, activeClassKey ?? '')}
                loading={saveMark.isPending}
                disabled={saveMark.isPending}
              />
            </View>
          </View>
        ) : null}
      </Modal>
    </>
  );
}

const createStyles = ({ colors, shadow }: Theme) =>
  StyleSheet.create({
    filters: { gap: 10 },
    fieldLabel: { ...fonts.semibold, textTransform: 'uppercase', letterSpacing: 0.6 },
    chipRow: { gap: 8, paddingRight: 8 },
    overviewTop: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 14 },
    overviewNames: { flex: 1, gap: 2 },
    overviewTeacher: { ...fonts.semibold, fontSize: 16 },
    overviewPct: { ...fonts.bold, fontSize: 24, letterSpacing: -0.5 },
    progressTrack: { height: 8, borderRadius: 4, backgroundColor: colors.divider, overflow: 'hidden' },
    progressFill: { height: '100%', borderRadius: 4, backgroundColor: colors.goodDot },
    taughtNote: { marginTop: spacing.xs, color: colors.muted },
    searchWrap: {
      marginTop: 16,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      minHeight: 48,
      paddingHorizontal: 14,
      borderRadius: radius.button,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.bg,
    },
    searchInput: { ...fonts.body, flex: 1, paddingVertical: 10, fontSize: 15, color: colors.ink },
    filterRow: { marginTop: 12, flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    unitList: { gap: 10 },
    unitCard: { backgroundColor: colors.card, borderRadius: radius.card, overflow: 'hidden', ...shadow.card },
    unitHeader: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 56, paddingHorizontal: 16, paddingVertical: 12 },
    unitDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.accent },
    unitTitle: { ...fonts.semibold, flex: 1, fontSize: 15 },
    unitFraction: { ...fonts.semibold },
    chapterList: { paddingHorizontal: 16, paddingBottom: 12, paddingTop: 4, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
    chapterRow: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 40, paddingVertical: 8 },
    checkbox: { width: 22, height: 22, borderRadius: 7, borderWidth: 1.5, borderColor: colors.border, backgroundColor: colors.card, alignItems: 'center', justifyContent: 'center' },
    checkboxDone: { backgroundColor: colors.goodDot, borderColor: colors.goodDot },
    chapterTitle: { flex: 1, fontSize: 15 },
    chapterTitleDone: { color: colors.faint, textDecorationLine: 'line-through' },
    hint: { paddingVertical: 8 },
    sheetBody: { gap: 12 },
    sheetActions: { flexDirection: 'row', gap: 8, justifyContent: 'flex-end' },
    formError: { ...fonts.semibold, color: colors.badFg },
    emptyCard: { alignItems: 'center', gap: 8, paddingVertical: 24, paddingHorizontal: 12 },
    centered: { textAlign: 'center' },
  });

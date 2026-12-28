import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, StyleSheet, TextInput, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useSubmitLock } from '@shared/hooks/use-submit-lock';
import { ApiError } from '@teacher/api/client';
import { CollapsingScreen } from '@teacher/components/collapsing-screen';
import { BackButton } from '@teacher/components/ui/app-header';
import { Button } from '@teacher/components/ui/button';
import { Card } from '@teacher/components/ui/card';
import { EmptyState } from '@teacher/components/ui/empty-state';
import { ErrorState } from '@teacher/components/ui/error-state';
import { Skeleton } from '@teacher/components/ui/skeleton';
import { Text } from '@teacher/components/ui/text';
import { useClasses, useExams } from '@teacher/features/dashboard/hooks';
import { sectionsOfClass, teachingClasses } from '@teacher/features/classes/roles';
import { parseIdParam, pickChoice, recallMarksChoice } from '@teacher/features/marks/choice';
import { AbsentToggle } from '@teacher/features/marks/absent-toggle';
import {
  buildEntries,
  cellKey,
  draftsFrom,
  entryProgress,
  invalidCells,
  shouldAutoAdvance,
  validateCell,
  type Drafts,
  type MarksSheet,
} from '@teacher/features/marks/entry';
import { useMarksSheet, useSaveMarks } from '@teacher/features/marks/hooks';
import { SaveSuccess } from '@teacher/features/save-success';
import { useT, type TFunction } from '@teacher/i18n';
import { tapHaptic } from '@teacher/motion/haptics';
import { CountPop } from '@teacher/motion/count-pop';
import { PressableScale } from '@teacher/motion/pressable-scale';
import { Reveal } from '@teacher/motion/reveal';
import { SlideUpBar } from '@teacher/motion/slide-up-bar';
import { fonts, radius, spacing, useStyles, useTheme, type Theme } from '@teacher/theme';

const saveErrorText = (error: unknown, t: TFunction): string => {
  if (error instanceof ApiError) {
    if (error.status === 403) return t('marks.enter.err403');
    if (error.status === 409) return t('marks.enter.err409');
    if (error.status === 400) return t('marks.enter.err400');
    if (error.isNetworkError || error.isTimeout) return t('marks.enter.errNetwork');
  }
  return t('marks.enter.errGeneric');
};

/** `validateCell` returns English text; show the translated equivalent. */
const cellErrorText = (error: string, maxMarks: number, t: TFunction): string =>
  error.startsWith('Out of') ? t('marks.enter.outOf', { max: maxMarks }) : t('marks.enter.enterNumber');

/** Page chrome shared by every state: large title, keyboard handling, optional sticky bar. */
function Shell({ subtitle, children, bar }: { subtitle?: string; children: ReactNode; bar?: ReactNode }) {
  const router = useRouter();
  const t = useT();
  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={shellStyles.flex}>
      <CollapsingScreen title={t('marks.enter.title')} subtitle={subtitle ?? t('marks.enter.subtitle')} leading={<BackButton onBack={() => (router.canGoBack() ? router.back() : router.replace('/teacher/(app)/(tabs)'))} />}>
        {children}
        {bar ? <View style={shellStyles.barSpacer} /> : null}
      </CollapsingScreen>
      {bar}
    </KeyboardAvoidingView>
  );
}

const shellStyles = StyleSheet.create({
  flex: { flex: 1 },
  barSpacer: { height: 120 },
});

/** Marks entry for one exam and class (from the Marks screen, or the last choice). */
export default function EnterMarksScreen() {
  const router = useRouter();
  const t = useT();
  const [savedCount, setSavedCount] = useState<number | null>(null);

  const leave = useCallback(() => {
    if (router.canGoBack()) router.back();
    else router.replace('/teacher/(app)/marks');
  }, [router]);

  return (
    <View style={shellStyles.flex}>
      <EnterMarksContent onSaved={setSavedCount} />
      {savedCount !== null ? (
        <SaveSuccess
          title={t('marks.enter.savedTitle')}
          subtitle={t('marks.enter.savedBody', { count: savedCount })}
          doneLabel={t('common.done')}
          onDone={leave}
          autoCloseMs={1200}
        />
      ) : null}
    </View>
  );
}

function EnterMarksContent({ onSaved }: { onSaved: (count: number) => void }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const params = useLocalSearchParams<{ examId?: string; classId?: string; sectionId?: string; subjectId?: string }>();
  const examsQuery = useExams();
  const classesQuery = useClasses();
  const exams = examsQuery.data ?? [];
  const classes = teachingClasses(classesQuery.data ?? []);

  const remembered = recallMarksChoice();
  const examParam = parseIdParam(params.examId);
  const classParam = parseIdParam(params.classId);
  const sectionParam = parseIdParam(params.sectionId);
  const activeExamId = pickChoice(examParam ?? remembered.examId, exams.map((e) => e.id));
  // A class in the link is used as is, or not at all: never swapped for another class.
  const classIds = classes.map((c) => c.id);
  const activeClassId = classParam !== null ? (classIds.includes(classParam) ? classParam : null) : pickChoice(remembered.classId, classIds);
  const classNotYours = classParam !== null && activeClassId === null && classesQuery.isSuccess;
  const activeExam = exams.find((e) => e.id === activeExamId);
  const activeClass = classes.find((c) => c.id === activeClassId);
  const activeSection = activeClass ? sectionsOfClass(activeClass).find((s) => s.id === sectionParam) ?? null : null;
  const activeSectionId = activeSection?.id ?? null;
  const focusedSubjectId = parseIdParam(params.subjectId);
  const subtitle =
    activeExam && activeClass
      ? `${activeExam.name} · ${activeClass.name}${activeClass.section ? ` ${activeClass.section}` : ''}${activeSection ? ` · ${activeSection.name}` : ''}`
      : undefined;

  const sheetQuery = useMarksSheet(activeExamId, activeClassId, activeSectionId);
  const refetchSheet = sheetQuery.refetch;
  const firstSheetFocus = useRef(true);
  useFocusEffect(
    useCallback(() => {
      if (firstSheetFocus.current) {
        firstSheetFocus.current = false;
        return;
      }
      void refetchSheet();
    }, [refetchSheet]),
  );

  if (examsQuery.isPending || classesQuery.isPending || (activeExamId !== null && activeClassId !== null && sheetQuery.isPending)) {
    return (
      <Shell subtitle={subtitle}>
        <View accessibilityLabel={t('common.loading')} style={styles.list}>
          <Skeleton height={132} />
          <Skeleton height={132} />
          <Skeleton height={132} />
        </View>
      </Shell>
    );
  }

  if ((classesQuery.isError && classesQuery.data === undefined) || (examsQuery.isError && examsQuery.data === undefined)) {
    return (
      <Shell>
        <Card>
          <ErrorState
            error={classesQuery.error ?? examsQuery.error}
            onRetry={() => {
              if (classesQuery.isError) void classesQuery.refetch();
              if (examsQuery.isError) void examsQuery.refetch();
            }}
          />
        </Card>
      </Shell>
    );
  }

  if (activeExamId === null || activeClassId === null) {
    return (
      <Shell>
        <Card>
          <EmptyState
            icon="ribbon-outline"
            title={t('marks.enter.nothingTitle')}
            message={classNotYours ? t('marks.enter.notYourClass') : t('marks.enter.nothingMessage')}
          />
        </Card>
      </Shell>
    );
  }

  if (sheetQuery.isError || !sheetQuery.data) {
    return (
      <Shell subtitle={subtitle}>
        <View style={styles.errorBox}>
          <Text style={styles.errorText}>{t('marks.enter.sheetError')}</Text>
          <PressableScale onPress={() => void sheetQuery.refetch()} accessibilityRole="button" style={styles.retry}>
            <Text style={styles.retryText}>{t('common.tryAgain')}</Text>
          </PressableScale>
        </View>
      </Shell>
    );
  }

  // Remount per sheet so drafts always start from what is saved.
  return <SheetEditor key={`${sheetQuery.data.exam.id}-${sheetQuery.data.classId}-${activeSectionId ?? 0}-${focusedSubjectId ?? 0}-${sheetQuery.dataUpdatedAt}`} sheet={sheetQuery.data} subtitle={subtitle} focusSubjectId={focusedSubjectId} onSaved={onSaved} />;
}

function ProgressTrack({ progress, warn }: { progress: number; warn: boolean }) {
  const styles = useStyles(createStyles);
  const width = useSharedValue(progress);
  useEffect(() => {
    width.set(withTiming(progress, { duration: 240 }));
  }, [progress, width]);
  const fill = useAnimatedStyle(() => ({ width: `${width.get() * 100}%` }));
  return (
    <View style={styles.track} accessibilityElementsHidden importantForAccessibility="no">
      <Animated.View style={[styles.fill, warn && styles.fillWarn, fill]} />
    </View>
  );
}

function SheetEditor({ sheet, subtitle, focusSubjectId, onSaved }: { sheet: MarksSheet; subtitle?: string; focusSubjectId?: number | null; onSaved: (count: number) => void }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const save = useSaveMarks(sheet.exam.id, sheet.classId);
  const submitLock = useSubmitLock();
  const [drafts, setDrafts] = useState<Drafts>(() => draftsFrom(sheet));
  const [focusedKey, setFocusedKey] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const inputRefs = useRef<Record<string, ComponentRef<typeof TextInput> | null>>({});

  const wantsFocus = focusSubjectId != null && sheet.subjects.some((s) => s.subjectId === focusSubjectId);
  const viewSheet: MarksSheet = wantsFocus
    ? { ...sheet, subjects: sheet.subjects.filter((s) => s.subjectId === focusSubjectId) }
    : sheet;
  const focused = wantsFocus ? (viewSheet.subjects.find((s) => s.subjectId === focusSubjectId) ?? null) : null;
  // A focused subject the teacher may not grade opens read-only instead of the lock screen.
  const readOnly = focused !== null && !focused.editable;
  const editable = viewSheet.subjects.filter((s) => s.editable);
  const entries = buildEntries(viewSheet, drafts);
  const bad = invalidCells(viewSheet, drafts);
  const { order, total, entered, allTotal, allEntered } = entryProgress(viewSheet, drafts);
  const needle = search.trim().toLowerCase();
  const shownStudents = needle === '' ? viewSheet.students : viewSheet.students.filter((st) => st.student.toLowerCase().includes(needle) || (st.admissionNo ?? '').toLowerCase().includes(needle));
  const complete = total > 0 && entered >= total && bad.length === 0;
  const canSubmit = complete && !save.isPending;
  const submittedView = complete && entries.length === 0;

  if (sheet.reason) {
    return (
      <Shell subtitle={subtitle}>
        <Text variant="caption" style={styles.note}>
          {sheet.reason}
        </Text>
      </Shell>
    );
  }
  if (readOnly && focused) {
    return (
      <Shell subtitle={subtitle}>
        <View style={styles.list}>
          <View style={styles.searchBox}>
            <TextInput
              accessibilityLabel={t('marks.enter.search')}
              placeholder={t('marks.enter.search')}
              placeholderTextColor={colors.faint}
              selectionColor={colors.accent}
              style={styles.searchInput}
              value={search}
              onChangeText={setSearch}
            />
          </View>
          {shownStudents.length === 0 ? (
            <Text variant="caption" style={styles.note}>{t('students.noMatch', { query: search })}</Text>
          ) : null}
          {shownStudents.map((student, studentIndex) => {
            const mark = student.marks.find((m) => m.examScheduleId === focused.examScheduleId);
            const value = !mark || (!mark.absent && mark.marksObtained === null) ? '—' : mark.absent ? 'AB' : `${mark.marksObtained} / ${focused.maxMarks}`;
            return (
              <Reveal key={student.studentId} index={studentIndex}>
                <View style={styles.studentCard}>
                  <View style={styles.studentHead}>
                    <Text numberOfLines={2} style={styles.studentName}>
                      {student.rollNumber !== null ? `${student.rollNumber}. ` : ''}
                      {student.student}
                    </Text>
                    <Text style={styles.readValue}>{value}</Text>
                  </View>
                </View>
              </Reveal>
            );
          })}
        </View>
      </Shell>
    );
  }
  if (editable.length === 0) {
    return (
      <Shell subtitle={subtitle}>
        <Card>
          <EmptyState icon="lock-closed-outline" title={t('marks.enter.lockedTitle')} message={t('marks.enter.lockedMessage')} />
        </Card>
      </Shell>
    );
  }

  const focusAfter = (key: string) => {
    const from = order.indexOf(key);
    for (const nextKey of order.slice(from + 1)) {
      if (drafts[nextKey]?.absent) continue;
      const input = inputRefs.current[nextKey];
      if (input) {
        input.focus();
        return;
      }
    }
    inputRefs.current[key]?.blur();
  };

  const setCell = (studentId: number, scheduleId: number, patch: Partial<Drafts[string]>) =>
    setDrafts((prev) => {
      const key = cellKey(studentId, scheduleId);
      return { ...prev, [key]: { ...(prev[key] ?? { text: '', absent: false }), ...patch } };
    });

  // mutateAsync, not mutate callbacks: saving refreshes the sheet, which remounts this editor,
  // and per-call callbacks are dropped once the component is gone.
  // Save Draft stores whatever is typed; Submit is the same save, gated on a
  // complete sheet — "Submitted" itself is derived below and survives remounts.
  const submit = () => {
    if (entries.length === 0) return;
    // Tier-1 guard: synchronous ref lock prevents duplicate calls within the same frame.
    if (save.isPending || !submitLock.acquire()) return;
    void save
      .mutateAsync(entries)
      .then(
        (r) => onSaved(r.saved + r.cleared),
        () => undefined,
      )
      .finally(() => {
        submitLock.release();
      });
  };

  // Save Draft may be partial: blanks stay blank. Only invalid typed marks block it.
  const canSave = entries.length > 0 && bad.length === 0 && !save.isPending;
  const progress = allTotal > 0 ? Math.min(1, allEntered / allTotal) : 0;
  const problem = bad.length > 0 ? t('marks.enter.fix', { count: bad.length }) : save.isError ? saveErrorText(save.error, t) : null;

  const bar = (
    <SlideUpBar style={[styles.saveBar, { paddingBottom: Math.max(insets.bottom, spacing.md) }]}>
      <View style={styles.progressRow} accessibilityLiveRegion="polite">
        <View style={styles.progressCount}>
          <CountPop value={allEntered} style={styles.progressNumber} />
          <Text style={styles.progressText}>{t('marks.enter.progressOf', { total: allTotal })}</Text>
        </View>
        {submittedView ? (
          <Text variant="caption" style={styles.submitted}>
            {t('marks.enter.submittedNote')}
          </Text>
        ) : problem ? (
          <Text accessibilityRole="alert" variant="caption" style={styles.problem} numberOfLines={2}>
            {problem}
          </Text>
        ) : null}
      </View>
      <ProgressTrack progress={progress} warn={bad.length > 0} />
      <View style={styles.saveRow}>
        <View style={styles.saveHalf}>
          <Button
            label={save.isPending ? t('marks.enter.saving') : t('marks.enter.saveDraft')}
            variant="secondary"
            onPress={submit}
            disabled={!canSave}
            loading={save.isPending}
            fullWidth
          />
        </View>
        <View style={styles.saveHalf}>
          <Button label={t('marks.enter.submit')} onPress={submit} disabled={!canSubmit} loading={save.isPending} fullWidth />
        </View>
      </View>
    </SlideUpBar>
  );

  return (
    <Shell subtitle={subtitle} bar={bar}>
      <View style={styles.searchBox}>
        <TextInput
          accessibilityLabel={t('marks.enter.search')}
          placeholder={t('marks.enter.search')}
          placeholderTextColor={colors.faint}
          selectionColor={colors.accent}
          style={styles.searchInput}
          value={search}
          onChangeText={setSearch}
        />
      </View>
      <View style={styles.list}>
        {shownStudents.length === 0 ? (
          <Text variant="caption" style={styles.note}>{t('students.noMatch', { query: search })}</Text>
        ) : null}
        {shownStudents.map((student, studentIndex) => (
          <Reveal key={student.studentId} index={studentIndex}>
            <View style={styles.studentCard}>
              <View style={styles.studentHead}>
                <Text numberOfLines={2} style={styles.studentName}>
                  {student.rollNumber !== null ? `${student.rollNumber}. ` : ''}
                  {student.student}
                </Text>
                {student.published ? <Text style={styles.published}>{t('marks.enter.published')}</Text> : null}
              </View>
              {editable.map((subject) => {
                const mark = student.marks.find((m) => m.examScheduleId === subject.examScheduleId);
                const key = cellKey(student.studentId, subject.examScheduleId);
                const draft = drafts[key] ?? { text: '', absent: false };
                const locked = !mark?.editable;
                const error = draft.absent || locked ? null : validateCell(draft.text, subject.maxMarks);
                const isLast = order[order.length - 1] === key;
                return (
                  <View key={subject.examScheduleId} style={styles.cell}>
                    <Text variant="caption" numberOfLines={1}>
                      {t('marks.enter.subjectMax', { subject: subject.subject, max: subject.maxMarks })}
                    </Text>
                    <View style={styles.cellRow}>
                      <TextInput
                        ref={(node) => {
                          inputRefs.current[key] = node;
                        }}
                        accessibilityLabel={t('marks.enter.cellLabel', { subject: subject.subject, student: student.student })}
                        editable={!locked && !draft.absent}
                        keyboardType="decimal-pad"
                        returnKeyType={isLast ? 'done' : 'next'}
                        submitBehavior={isLast ? 'blurAndSubmit' : 'submit'}
                        onSubmitEditing={() => focusAfter(key)}
                        onFocus={() => setFocusedKey(key)}
                        onBlur={() => setFocusedKey((current) => (current === key ? null : current))}
                        placeholder={locked ? '—' : `/ ${subject.maxMarks}`}
                        placeholderTextColor={colors.faint}
                        selectionColor={colors.accent}
                        style={[styles.input, focusedKey === key && styles.inputFocused, (locked || draft.absent) && styles.inputOff, error ? styles.inputWarn : null]}
                        value={draft.absent ? '' : draft.text}
                        onChangeText={(text) => {
                          setCell(student.studentId, subject.examScheduleId, { text });
                          if (shouldAutoAdvance(text, subject.maxMarks)) {
                            tapHaptic();
                            focusAfter(key);
                          }
                        }}
                      />
                      <AbsentToggle
                        on={draft.absent}
                        disabled={locked}
                        label={t('marks.enter.absent')}
                        accessibilityLabel={`${t('marks.enter.absent')}: ${student.student}, ${subject.subject}`}
                        onPress={() => setCell(student.studentId, subject.examScheduleId, { absent: !draft.absent, text: '' })}
                      />
                    </View>
                    {error ? (
                      <Text accessibilityRole="alert" style={styles.cellWarn}>
                        {cellErrorText(error, subject.maxMarks, t)}
                      </Text>
                    ) : null}
                  </View>
                );
              })}
            </View>
          </Reveal>
        ))}
      </View>
    </Shell>
  );
}

const createStyles = ({ colors, shadow }: Theme) =>
  StyleSheet.create({
    note: { lineHeight: 19 },
    list: { gap: 10 },
    searchBox: { marginBottom: 2 },
    searchInput: {
      ...fonts.medium,
      height: 48,
      borderRadius: radius.md,
      borderWidth: 1,
      borderColor: colors.border,
      paddingHorizontal: 16,
      fontSize: 15,
      color: colors.ink,
      backgroundColor: colors.card,
    },
    readValue: { ...fonts.bold, fontSize: 17, color: colors.ink },
    submitted: { ...fonts.semibold, color: colors.goodFg },
    saveRow: { flexDirection: 'row', gap: spacing.sm },
    saveHalf: { flex: 1 },
    errorBox: { padding: 16, backgroundColor: colors.badBg, borderRadius: radius.card, gap: 8 },
    errorText: { ...fonts.semibold, color: colors.badFg },
    retry: { alignSelf: 'flex-start', minHeight: 44, justifyContent: 'center' },
    retryText: { ...fonts.semibold, color: colors.accentInk },
    studentCard: { backgroundColor: colors.card, borderRadius: radius.card, padding: 14, gap: 12, ...shadow.card },
    studentHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
    studentName: { ...fonts.semibold, fontSize: 17, flexShrink: 1 },
    published: { ...fonts.semibold, fontSize: 12, color: colors.muted },
    cell: { gap: 6 },
    cellRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    input: {
      ...fonts.bold,
      flex: 1,
      height: 56,
      borderRadius: radius.md,
      borderWidth: 1.5,
      borderColor: colors.border,
      paddingHorizontal: 16,
      fontSize: 24,
      color: colors.ink,
      backgroundColor: colors.bg,
      fontVariant: ['tabular-nums'],
    },
    inputFocused: { borderColor: colors.accent },
    inputOff: { backgroundColor: colors.divider, color: colors.faint },
    inputWarn: { borderColor: colors.warnFg, backgroundColor: colors.warnBg, color: colors.warnFg },
    cellWarn: { ...fonts.medium, fontSize: 13, color: colors.warnFg },
    saveBar: {
      position: 'absolute',
      left: 0,
      right: 0,
      bottom: 0,
      paddingHorizontal: spacing.xl,
      paddingTop: spacing.md,
      gap: spacing.sm,
      backgroundColor: colors.card,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: colors.border,
    },
    progressRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: spacing.md },
    progressCount: { flexDirection: 'row', alignItems: 'baseline', gap: 6 },
    progressNumber: { ...fonts.bold, fontSize: 22, color: colors.ink },
    progressText: { ...fonts.medium, fontSize: 14, color: colors.muted },
    problem: { ...fonts.semibold, flexShrink: 1, textAlign: 'right', color: colors.warnFg },
    track: { height: 6, borderRadius: 3, backgroundColor: colors.divider, overflow: 'hidden' },
    fill: { height: '100%', borderRadius: 3, backgroundColor: colors.goodDot },
    fillWarn: { backgroundColor: colors.warnFg },
  });

import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useCallback, useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, StyleSheet, View } from 'react-native';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';

import { ActionBar } from '@teacher/components/form/action-bar';
import { layoutTransition } from '@teacher/motion/presets';
import { FieldInput } from '@teacher/components/form/field-input';
import { CollapsingScreen } from '@teacher/components/collapsing-screen';
import { BackButton } from '@teacher/components/ui/app-header';
import { Button } from '@teacher/components/ui/button';
import { Card } from '@teacher/components/ui/card';
import { DatePicker } from '@teacher/components/ui/date-picker';
import { Input } from '@teacher/components/ui/input';
import { ErrorState } from '@teacher/components/ui/error-state';
import { LoadingState } from '@teacher/components/ui/loading-state';
import { Select } from '@teacher/components/ui/select';
import { SuccessOverlay } from '@teacher/components/ui/success-overlay';
import { Text } from '@teacher/components/ui/text';
import { useAssignment, useAssignments, useSaveAssignment } from '@teacher/features/assignments/hooks';
import { recentForClass } from '@teacher/features/assignments/completion';
import { useClasses } from '@teacher/features/dashboard/hooks';
import { teachingTargets } from '@teacher/features/classes/roles';
import { useLocale, useT } from '@teacher/i18n';
import { PressableScale } from '@teacher/motion/pressable-scale';
import { Reveal } from '@teacher/motion/reveal';
import { fonts, useTheme } from '@teacher/theme';

type ExistingAssignment = ReturnType<typeof useAssignment>['data'];

/** Parses a YYYY-MM-DD prefix as a local calendar date (no timezone shift). */
function parseDay(value: string | null | undefined): Date | null {
  const match = value ? /^(\d{4})-(\d{2})-(\d{2})/.exec(value) : null;
  if (!match) return null;
  return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
}

function formatDay(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

/** Create / edit assignment — saves through POST/PUT /api/assignments. */
export default function CreateAssignmentScreen() {
  const params = useLocalSearchParams<{ id?: string; classId?: string; sectionId?: string }>();
  const editId = typeof params.id === 'string' ? params.id : undefined;
  const presetClassId = params.classId ? Number(params.classId) : null;
  const presetSectionId = params.sectionId ? Number(params.sectionId) : null;
  const existing = useAssignment(editId);
  const router = useRouter();
  const t = useT();
  // Editing must never start from a blank form: if the saved record has not
  // loaded (or failed), saving would overwrite it with empty fields.
  if (editId && !existing.data) {
    return (
      <CollapsingScreen
        title={t('assignments.form.editTitle')}
        leading={<BackButton onBack={() => (router.canGoBack() ? router.back() : router.replace('/teacher/(app)/(tabs)'))} />}
      >
        {existing.isError ? (
          <Card>
            <ErrorState error={existing.error} onRetry={() => void existing.refetch()} />
          </Card>
        ) : (
          <LoadingState />
        )}
      </CollapsingScreen>
    );
  }
  // The form remounts once the saved record arrives, so its fields start from the saved values.
  return <AssignmentForm key={existing.data ? `edit-${editId}` : 'new'} editId={editId} existing={existing.data} presetClassId={Number.isInteger(presetClassId) ? presetClassId : null} presetSectionId={Number.isInteger(presetSectionId) ? presetSectionId : null} />;
}

type SavedKind = 'created' | 'saved' | 'draft';

function AssignmentForm({ editId, existing, presetClassId, presetSectionId }: { editId: string | undefined; existing: ExistingAssignment; presetClassId: number | null; presetSectionId: number | null }) {
  const router = useRouter();
  const t = useT();
  const locale = useLocale();
  const { colors } = useTheme();
  const save = useSaveAssignment();
  const classesQuery = useClasses();
  const classes = classesQuery.data ?? [];
  const assignmentsQuery = useAssignments();

  const [title, setTitle] = useState(existing?.title ?? '');
  const [description, setDescription] = useState(existing?.description ?? '');
  const [targetKey, setTargetKey] = useState<string | null>(null);
  const [maxMarks, setMaxMarks] = useState(
    existing ? (existing.max_marks === null ? '' : String(Number(existing.max_marks))) : '',
  );
  const [dueDate, setDueDate] = useState<Date | null>(parseDay(existing?.due_date));
  const [showErrors, setShowErrors] = useState(false);
  const [showMore, setShowMore] = useState(Boolean(existing?.max_marks));
  const [saved, setSaved] = useState<SavedKind | null>(null);
  const finish = useCallback(() => (router.canGoBack() ? router.back() : router.replace('/teacher/(app)/(tabs)')), [router]);

  // Canonical assigned targets only: class + section + subject. A preset or
  // deep-linked class outside scope falls back to the first assigned target.
  const targets = teachingTargets(classes);
  const activeTarget =
    targets.find((target) => target.key === targetKey) ??
    // Tapped section wins over the first section of the class: homework
    // created from Class 1 B must not default to Class 1 A.
    targets.find(
      (target) =>
        target.classId === (existing?.class_id ?? presetClassId) &&
        (presetSectionId === null || target.sectionId === presetSectionId) &&
        (existing?.subject_id == null || target.subjectId === Number(existing.subject_id)),
    ) ??
    targets[0] ??
    null;
  const activeClassId = activeTarget?.classId ?? null;
  const marksValue = maxMarks.trim() === '' ? null : Number(maxMarks);

  // Previous homework of the selected class (same cache as the list tab —
  // no extra network call). Tapping one opens its details, where marking
  // happens, so the teacher can continue from earlier work.
  const previous = recentForClass(assignmentsQuery.data ?? [], activeClassId, editId, 5, activeTarget?.subjectId ?? null);

  const formatDue = (value: string | null): string | null => {
    const day = parseDay(value);
    if (!day) return null;
    return day.toLocaleDateString(locale === 'hi' ? 'hi-IN' : 'en-IN', { day: 'numeric', month: 'short' });
  };

  const errors = {
    title: title.trim() ? null : t('assignments.form.titleRequired'),
    class: activeClassId === null ? t('assignments.form.classRequired') : null,
    marks: marksValue !== null && (!Number.isFinite(marksValue) || marksValue <= 0) ? t('assignments.form.marksInvalid') : null,
  };

  const submit = (status: 'active' | 'draft') => {
    setShowErrors(true);
    if (errors.title || errors.class || errors.marks || activeClassId === null) return;
    // Tier-1 guard: Draft + Create share one mutation — never queue two.
    if (save.isPending) return;
    save.mutate(
      {
        id: editId,
        input: {
          title: title.trim(),
          description: description.trim() || null,
          class_id: activeClassId,
          subject_id: activeTarget?.subjectId ?? null,
          section_id: activeTarget?.sectionId ?? null,
          due_date: dueDate ? formatDay(dueDate) : null,
          max_marks: marksValue,
          ...(editId ? {} : { status }),
        },
      },
      {
        onSuccess: () => setSaved(editId ? 'saved' : status === 'draft' ? 'draft' : 'created'),
        onError: () => Alert.alert(t('assignments.form.saveFailed'), t('assignments.form.saveFailedMessage')),
      },
    );
  };

  const classOptions = targets.map((target) => ({ value: target.key, label: target.label }));

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={[styles.flex, { backgroundColor: colors.bg }]}>
      <View style={styles.flex}>
        <CollapsingScreen
          title={editId ? t('assignments.form.editTitle') : t('assignments.form.createTitle')}
          leading={<BackButton onBack={() => (router.canGoBack() ? router.back() : router.replace('/teacher/(app)/(tabs)'))} />}
        >
          <Reveal index={0}>
            <Card>
              <View style={styles.fields}>
                <View>
                  <Select
                    label={t('assignments.form.class')}
                    value={activeTarget?.key ?? null}
                    options={classOptions}
                    onSelect={(value) => setTargetKey(value)}
                    placeholder={classesQuery.isPending ? t('assignments.form.classLoading') : t('assignments.form.classPlaceholder')}
                    disabled={targets.length === 0}
                  />
                  {classesQuery.isError ? (
                    <View style={styles.classErrorRow}>
                      <Text variant="caption" color="danger" style={styles.flex}>
                        {t('errors.genericTitle')}
                      </Text>
                      <Button label={t('common.tryAgain')} variant="ghost" size="sm" onPress={() => void classesQuery.refetch()} />
                    </View>
                  ) : !classesQuery.isPending && targets.length === 0 ? (
                    <Text variant="caption" color="danger" style={styles.fieldError}>
                      {t('assignments.form.noAssignedClass')}
                    </Text>
                  ) : showErrors && errors.class ? (
                    <Text variant="caption" color="danger" style={styles.fieldError}>
                      {errors.class}
                    </Text>
                  ) : null}
                </View>
                <Input
                  label={t('assignments.form.title')}
                  value={title}
                  onChangeText={setTitle}
                  placeholder={t('assignments.form.titlePlaceholder')}
                  autoCapitalize="sentences"
                  error={showErrors ? errors.title : null}
                />
                <DatePicker label={t('assignments.form.dueDate')} value={dueDate} onChange={setDueDate} />
                <FieldInput
                  label={t('assignments.form.instructions')}
                  value={description}
                  onChangeText={setDescription}
                  placeholder={t('assignments.form.instructionsPlaceholder')}
                  multiline
                  minHeight={96}
                />
              </View>
            </Card>
          </Reveal>

          {activeClassId !== null ? (
            <Reveal index={1}>
              <Text variant="label" style={styles.sectionLabel}>
                {t('assignments.form.prevHomework')}
              </Text>
              {assignmentsQuery.isPending && assignmentsQuery.fetchStatus === 'paused' ? (
                <Card>
                  <View style={styles.prevStateRow}>
                    <Text variant="caption" style={styles.flex}>{t('assignments.form.prevHomeworkOffline')}</Text>
                    <Button label={t('common.tryAgain')} variant="ghost" size="sm" onPress={() => void assignmentsQuery.refetch()} />
                  </View>
                </Card>
              ) : assignmentsQuery.isPending ? (
                <Card>
                  <Text variant="caption">{t('common.loading')}</Text>
                </Card>
              ) : assignmentsQuery.isError && assignmentsQuery.data === undefined ? (
                <Card>
                  <View style={styles.prevStateRow}>
                    <Text variant="caption" color="danger" style={styles.flex}>{t('assignments.form.prevHomeworkError')}</Text>
                    <Button label={t('common.tryAgain')} variant="ghost" size="sm" onPress={() => void assignmentsQuery.refetch()} />
                  </View>
                </Card>
              ) : previous.length === 0 ? (
                <Card>
                  <Text variant="caption">{t('assignments.form.prevHomeworkEmpty')}</Text>
                </Card>
              ) : (
                <Card>
                  <View style={styles.prevList}>
                    {previous.map((a) => {
                      const due = formatDue(a.due_date);
                      return (
                        <PressableScale
                          key={String(a.id)}
                          scaleTo={0.985}
                          style={styles.prevRow}
                          accessibilityRole="button"
                          accessibilityLabel={a.title}
                          onPress={() => router.push({ pathname: '/teacher/(app)/assignments/details', params: { id: String(a.id) } } as never)}
                        >
                          <View style={styles.prevText}>
                            <Text numberOfLines={1} style={styles.prevTitle}>
                              {a.title}
                            </Text>
                            <Text variant="caption" tabular numberOfLines={1}>
                              {due ?? t('assignments.noDue')} · {a.submitted_count}/{a.total_students}
                            </Text>
                          </View>
                          <Ionicons name="chevron-forward" size={18} color={colors.faint} />
                        </PressableScale>
                      );
                    })}
                  </View>
                </Card>
              )}
            </Reveal>
          ) : null}

          <Reveal index={2}>
            <PressableScale
              onPress={() => setShowMore((open) => !open)}
              accessibilityRole="button"
              accessibilityState={{ expanded: showMore }}
              style={styles.moreToggle}
            >
              <Text variant="label" color="primaryColor">
                {showMore ? t('assignments.form.fewerOptions') : t('assignments.form.moreOptions')}
              </Text>
              <Ionicons name={showMore ? 'chevron-up' : 'chevron-down'} size={16} color={colors.accentInk} />
            </PressableScale>
            {showMore ? (
              <Animated.View entering={FadeIn.duration(200)} exiting={FadeOut.duration(120)} layout={layoutTransition}>
                <Card>
                  <View style={styles.fields}>
                    <FieldInput
                      label={t('assignments.form.maxMarks')}
                      value={maxMarks}
                      onChangeText={setMaxMarks}
                      placeholder={t('assignments.form.maxMarksPlaceholder')}
                      keyboardType="decimal-pad"
                      error={showErrors ? errors.marks : null}
                    />
                    {dueDate ? (
                      <Button label={t('assignments.form.clearDate')} variant="ghost" size="sm" icon="close-circle" onPress={() => setDueDate(null)} />
                    ) : null}
                    {!editId ? (
                      <Button
                        label={t('assignments.form.saveDraft')}
                        variant="secondary"
                        onPress={() => submit('draft')}
                        disabled={save.isPending || activeClassId === null || classesQuery.isPending || classesQuery.isError}
                        fullWidth
                      />
                    ) : null}
                  </View>
                </Card>
              </Animated.View>
            ) : null}
          </Reveal>
        </CollapsingScreen>

        <ActionBar>
          <Button
            label={save.isPending ? t('assignments.form.saving') : editId ? t('assignments.form.saveChanges') : t('assignments.form.create')}
            onPress={() => submit('active')}
            loading={save.isPending}
            disabled={activeClassId === null || classesQuery.isPending || classesQuery.isError}
            fullWidth
          />
        </ActionBar>
        <SuccessOverlay
          visible={saved !== null}
          title={saved === 'draft' ? t('assignments.form.draftTitle') : saved === 'saved' ? t('assignments.form.savedTitle') : t('assignments.form.createdTitle')}
          onDone={finish}
        />
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  fields: { gap: 16 },
  fieldError: { marginTop: 8 },
  classErrorRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 6 },
  moreToggle: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, minHeight: 44 },
  sectionLabel: { ...fonts.semibold, textTransform: 'uppercase', letterSpacing: 0.6, paddingHorizontal: 4, marginBottom: 8 },
  prevStateRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  prevList: { gap: 4 },
  prevRow: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 56, paddingVertical: 8 },
  prevText: { flex: 1, gap: 2 },
  prevTitle: { ...fonts.semibold, fontSize: 15 },
});

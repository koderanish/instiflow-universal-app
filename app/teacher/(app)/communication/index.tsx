import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { useSubmitLock } from '@shared/hooks/use-submit-lock';
import { ApiError } from '@teacher/api/client';
import { CollapsingScreen } from '@teacher/components/collapsing-screen';
import { ActionBar } from '@teacher/components/form/action-bar';
import { FieldInput } from '@teacher/components/form/field-input';
import { BackButton } from '@teacher/components/ui/app-header';
import { Button } from '@teacher/components/ui/button';
import { Card } from '@teacher/components/ui/card';
import { ChoiceChip } from '@teacher/components/ui/choice-chip';
import { Input } from '@teacher/components/ui/input';
import { SuccessOverlay } from '@teacher/components/ui/success-overlay';
import { Text } from '@teacher/components/ui/text';
import { TARGET_TYPES, CONTENT_MAX, TITLE_MAX, canSend, validateDraft, type NoticeDraft, type TargetType } from '@teacher/features/communication/compose';
import { useParentGroups, useParentsSearch, useSendNotice } from '@teacher/features/communication/hooks';
import { useClasses } from '@teacher/features/dashboard/hooks';
import { useT } from '@teacher/i18n';
import { Reveal } from '@teacher/motion/reveal';
import { useTheme } from '@teacher/theme';

// ---- helpers ----

const sendErrorText = (error: unknown, t: ReturnType<typeof useT>): string => {
  if (error instanceof ApiError) {
    if (error.status === 401) return t('communication.errorSessionExpired');
    // Phase 11: notices are opt-in per role — direct the teacher to the admin.
    if (error.status === 403) return t('communication.errorForbidden');
    if (error.isNetworkError || error.isTimeout) return t('communication.errorNetwork');
    if (error.status === 400) return t('communication.errorBadRequest');
  }
  return t('communication.errorGeneric');
};

/** A single selectable row for classes / groups / parents */
function TargetRow({
  id,
  label,
  detail,
  selected,
  onToggle,
}: {
  id: number;
  label: string;
  detail?: string;
  selected: boolean;
  onToggle: (id: number) => void;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={() => onToggle(id)}
      style={[
        styles.targetRow,
        {
          backgroundColor: selected ? colors.accent + '18' : colors.card,
          borderColor: selected ? colors.accent : colors.border,
        },
      ]}
    >
      <View style={styles.targetRowInner}>
        <View style={styles.targetRowText}>
          <Text variant="body" style={selected && { color: colors.accent, fontWeight: '600' }}>
            {label}
          </Text>
          {!!detail && (
            <Text variant="caption" style={{ color: colors.muted }}>
              {detail}
            </Text>
          )}
        </View>
        <View
          style={[
            styles.checkbox,
            {
              borderColor: selected ? colors.accent : colors.border,
              backgroundColor: selected ? colors.accent : 'transparent',
            },
          ]}
        >
          {selected && <Ionicons name="checkmark" size={14} color="#fff" />}
        </View>
      </View>
    </Pressable>
  );
}

/** Compose a notice for parents. Opened from "+ Notice" on the Messages tab. */
export default function CommunicationScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const t = useT();
  const send = useSendNotice();
  const submitLock = useSubmitLock();

  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [targetType, setTargetType] = useState<TargetType>('classes');
  const [targetIds, setTargetIds] = useState<number[]>([]);
  const [parentSearch, setParentSearch] = useState('');
  const [touched, setTouched] = useState(false);
  const [sent, setSent] = useState(false);
  const dismissSent = useCallback(() => setSent(false), []);

  // Data for pickers
  const classesQuery = useClasses();
  const groupsQuery = useParentGroups();
  const parentsQuery = useParentsSearch(parentSearch);

  const draft: NoticeDraft = { title, content, targetType, targetIds };
  const draftErrors = touched ? validateDraft(draft) : {};

  const titleError = draftErrors.title
    ? title.trim().length === 0
      ? t('communication.titleRequired')
      : t('communication.titleTooLong', { max: TITLE_MAX })
    : null;
  const contentError = draftErrors.content
    ? content.trim().length === 0
      ? t('communication.messageRequired')
      : t('communication.messageTooLong', { max: CONTENT_MAX })
    : null;
  const targetError = touched && draftErrors.target ? draftErrors.target : null;

  // Reset targetIds when switching target type
  const handleTargetTypeChange = (next: TargetType) => {
    setTargetType(next);
    setTargetIds([]);
    setParentSearch('');
  };

  const toggleId = useCallback((id: number) => {
    setTargetIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }, []);

  const submit = () => {
    setTouched(true);
    if (!canSend(draft)) return;
    // Tier-1 guard: synchronous ref lock prevents duplicate sends within the same frame.
    if (send.isPending || !submitLock.acquire()) return;
    send.mutate(draft, {
      onSuccess: () => {
        setTitle('');
        setContent('');
        setTargetIds([]);
        setTouched(false);
        setSent(true);
      },
      onError: (e) => Alert.alert(t('communication.sendFailed'), sendErrorText(e, t)),
      onSettled: () => {
        submitLock.release();
      },
    });
  };

  // Build picker rows based on target type
  const pickerContent = useMemo(() => {
    if (targetType === 'classes') {
      const classes = classesQuery.data ?? [];
      if (classesQuery.isPending) return null;
      return classes.map((c) => ({
        id: c.id,
        label: `${c.name}${c.section ? ` – ${c.section}` : ''}`,
        detail: c.is_class_teacher ? t('communication.classTeacher') : undefined,
      }));
    }
    if (targetType === 'groups') {
      if (groupsQuery.isPending) return null;
      const groups = groupsQuery.data ?? [];
      return groups.map((g) => ({
        id: g.id,
        label: g.name,
        detail: t('communication.membersCount', { count: g.member_count }),
      }));
    }
    // parents
    if (parentsQuery.isPending && !parentsQuery.data) return null;
    const parents = parentsQuery.data ?? [];
    return parents.map((p) => ({
      id: p.user_id,
      label: p.name ?? t('communication.unknownParent'),
      detail: p.children ?? undefined,
    }));
  }, [targetType, classesQuery.data, classesQuery.isPending, groupsQuery.data, groupsQuery.isPending, parentsQuery.data, parentsQuery.isPending, t]);

  const pickerError = targetType === 'classes'
    ? (classesQuery.isError ? () => void classesQuery.refetch() : null)
    : targetType === 'groups'
      ? (groupsQuery.isError ? () => void groupsQuery.refetch() : null)
      : parentsQuery.isError
        ? () => void parentsQuery.refetch()
        : null;

  const selectedLabel = useMemo(() => {
    if (!targetIds.length) return null;
    return t('communication.selectedCount', { count: targetIds.length });
  }, [targetIds.length, t]);

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={[styles.flex, { backgroundColor: colors.bg }]}>
      <CollapsingScreen
        title={t('communication.title')}
        subtitle={t('communication.subtitle')}
        leading={<BackButton onBack={() => (router.canGoBack() ? router.back() : router.replace('/teacher/(app)/(tabs)'))} />}
      >
        <Reveal index={0}>
          <Card>
            <View style={styles.section}>
              <Input
                label={t('communication.titleLabel')}
                value={title}
                onChangeText={setTitle}
                placeholder={t('communication.titlePlaceholder')}
                autoCapitalize="sentences"
                error={titleError}
              />
              <FieldInput
                label={t('communication.messageLabel')}
                value={content}
                onChangeText={setContent}
                placeholder={t('communication.messagePlaceholder')}
                multiline
                minHeight={120}
                maxLength={CONTENT_MAX + 100}
                hint={`${content.trim().length}/${CONTENT_MAX}`}
                error={contentError}
              />
            </View>
          </Card>
        </Reveal>

        <Reveal index={1}>
          <Card style={styles.targetCard}>
            {/* Target type chips */}
            <View style={styles.section}>
              <Text variant="label">{t('communication.sendTo')}</Text>
              <View style={styles.chips}>
                {TARGET_TYPES.map((item) => (
                  <ChoiceChip
                    key={item.value}
                    label={
                      item.value === 'classes'
                        ? t('communication.byClass')
                        : item.value === 'groups'
                          ? t('communication.byGroup')
                          : t('communication.selectParents')
                    }
                    selected={targetType === item.value}
                    onPress={() => handleTargetTypeChange(item.value)}
                  />
                ))}
              </View>
              {!!selectedLabel && (
                <Text variant="caption" style={{ color: colors.accent, marginTop: 4 }}>
                  {selectedLabel}
                </Text>
              )}
              {!!targetError && (
                <Text variant="caption" style={{ color: colors.badFg, marginTop: 4 }}>
                  {targetError}
                </Text>
              )}
            </View>

            {/* Search bar (only for parents) */}
            {targetType === 'parents' && (
              <Input
                label={t('communication.searchLabel')}
                icon="search-outline"
                value={parentSearch}
                onChangeText={setParentSearch}
                placeholder={t('communication.searchPlaceholder')}
              />
            )}

            {/* Picker list */}
            <ScrollView style={styles.pickerScroll} showsVerticalScrollIndicator={false} nestedScrollEnabled>
              {pickerError ? (
                <View style={{ padding: 16, alignItems: 'center', gap: 8 }}>
                  <Text variant="caption" style={{ color: colors.badFg, textAlign: 'center' }}>
                    {t('communication.pickerError')}
                  </Text>
                  <Button label={t('common.tryAgain')} variant="secondary" size="sm" onPress={pickerError} />
                </View>
              ) : pickerContent === null ? (
                <Text variant="caption" style={{ color: colors.muted, padding: 16, textAlign: 'center' }}>
                  {t('communication.loading')}
                </Text>
              ) : pickerContent.length === 0 ? (
                <Text variant="caption" style={{ color: colors.muted, padding: 16, textAlign: 'center' }}>
                  {targetType === 'groups' ? t('communication.noGroups') : t('communication.noResults')}
                </Text>
              ) : (
                pickerContent.map((item) => (
                  <TargetRow
                    key={item.id}
                    id={item.id}
                    label={item.label}
                    detail={item.detail}
                    selected={targetIds.includes(item.id)}
                    onToggle={toggleId}
                  />
                ))
              )}
            </ScrollView>
          </Card>
        </Reveal>
      </CollapsingScreen>

      <ActionBar>
        <Button label={t('communication.send')} onPress={submit} loading={send.isPending} fullWidth />
      </ActionBar>

      <SuccessOverlay
        visible={sent}
        title={t('communication.sentTitle')}
        message={t('communication.sentMessage')}
        onDone={dismissSent}
      />
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  section: { gap: 14 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 },
  targetCard: { paddingBottom: 0 },
  pickerScroll: { maxHeight: 280, marginTop: 4, marginHorizontal: -16 },
  targetRow: {
    borderWidth: 1,
    marginHorizontal: 16,
    marginVertical: 4,
    borderRadius: 10,
    padding: 12,
  },
  targetRowInner: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  targetRowText: { flex: 1, gap: 2 },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
});

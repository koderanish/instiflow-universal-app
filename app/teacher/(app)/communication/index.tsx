import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';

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
import { Reveal } from '@teacher/motion/reveal';
import { useTheme } from '@teacher/theme';

// ---- helpers ----

const sendErrorText = (error: unknown): string => {
  if (error instanceof ApiError) {
    if (error.status === 401) return 'Session expired. Please log in again.';
    // Phase 11: notices are opt-in per role — direct the teacher to the admin.
    if (error.status === 403) return 'Notice permission required. Contact your administrator.';
    if (error.isNetworkError || error.isTimeout) return 'Could not reach the school server. Check your connection.';
    if (error.status === 400) return 'Please check the form and try again.';
  }
  return 'Something went wrong. Please try again.';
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
  const send = useSendNotice();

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
      ? 'Title is required'
      : `Keep the title under ${TITLE_MAX} characters`
    : null;
  const contentError = draftErrors.content
    ? content.trim().length === 0
      ? 'Message is required'
      : `Keep the message under ${CONTENT_MAX} characters`
    : null;
  const targetError = touched && draftErrors.target ? draftErrors.target : null;

  // Reset targetIds when switching target type
  const handleTargetTypeChange = (t: TargetType) => {
    setTargetType(t);
    setTargetIds([]);
    setParentSearch('');
  };

  const toggleId = useCallback((id: number) => {
    setTargetIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }, []);

  const submit = () => {
    setTouched(true);
    if (!canSend(draft)) return;
    // Tier-1 guard: the button disables a frame later — never fire twice.
    if (send.isPending) return;
    send.mutate(draft, {
      onSuccess: () => {
        setTitle('');
        setContent('');
        setTargetIds([]);
        setTouched(false);
        setSent(true);
      },
      onError: (e) => Alert.alert('Notice not sent', sendErrorText(e)),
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
        detail: c.is_class_teacher ? 'Class teacher' : undefined,
      }));
    }
    if (targetType === 'groups') {
      if (groupsQuery.isPending) return null;
      const groups = groupsQuery.data ?? [];
      return groups.map((g) => ({
        id: g.id,
        label: g.name,
        detail: `${g.member_count} members`,
      }));
    }
    // parents
    if (parentsQuery.isPending && !parentsQuery.data) return null;
    const parents = parentsQuery.data ?? [];
    return parents.map((p) => ({
      id: p.user_id,
      label: p.name ?? 'Unknown',
      detail: p.children ?? undefined,
    }));
  }, [targetType, classesQuery.data, classesQuery.isPending, groupsQuery.data, groupsQuery.isPending, parentsQuery.data, parentsQuery.isPending]);

  const selectedLabel = useMemo(() => {
    if (!targetIds.length) return null;
    return `${targetIds.length} selected`;
  }, [targetIds.length]);

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={[styles.flex, { backgroundColor: colors.bg }]}>
      <CollapsingScreen
        title="Send Notice"
        subtitle="Notify selected parents"
        leading={<BackButton onBack={() => router.back()} />}
      >
        <Reveal index={0}>
          <Card>
            <View style={styles.section}>
              <Input
                label="Title"
                value={title}
                onChangeText={setTitle}
                placeholder="e.g. Annual Sports Meet"
                autoCapitalize="sentences"
                error={titleError}
              />
              <FieldInput
                label="Message"
                value={content}
                onChangeText={setContent}
                placeholder="Write the notice content here…"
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
              <Text variant="label">Send to</Text>
              <View style={styles.chips}>
                {TARGET_TYPES.map((t) => (
                  <ChoiceChip
                    key={t.value}
                    label={
                      t.value === 'classes'
                        ? 'By Class'
                        : t.value === 'groups'
                          ? 'By Group'
                          : 'Select Parents'
                    }
                    selected={targetType === t.value}
                    onPress={() => handleTargetTypeChange(t.value)}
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
                label="Search"
                icon="search-outline"
                value={parentSearch}
                onChangeText={setParentSearch}
                placeholder="Search parents by name or phone"
              />
            )}

            {/* Picker list */}
            <ScrollView style={styles.pickerScroll} showsVerticalScrollIndicator={false} nestedScrollEnabled>
              {pickerContent === null ? (
                <Text variant="caption" style={{ color: colors.muted, padding: 16, textAlign: 'center' }}>
                  Loading…
                </Text>
              ) : pickerContent.length === 0 ? (
                <Text variant="caption" style={{ color: colors.muted, padding: 16, textAlign: 'center' }}>
                  {targetType === 'groups' ? 'No groups yet. Admin can create groups.' : 'No results found.'}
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
        <Button label="Send Notice" onPress={submit} loading={send.isPending} fullWidth />
      </ActionBar>

      <SuccessOverlay visible={sent} title="Notice Sent!" message="Parents will receive a push notification." onDone={dismissSent} />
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

import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, StyleSheet, View } from 'react-native';

import { TextArea } from '@teacher/components/form/text-area';
import { Badge, BottomSheet, Button, Card, ChoiceChip, ErrorState, SkeletonList, Text } from '@teacher/components/ui';
import { useAddRemark, useDeleteRemark, useStudentRemarks } from '@teacher/features/remarks/hooks';
import { canDeleteRemark, canSubmitRemark, formatRemarkDate, kindTone, remainingChars, REMARK_KINDS, REMARK_MAX_LENGTH, type Remark, type RemarkKind } from '@teacher/features/remarks/model';
import { useLocale, useT } from '@teacher/i18n';
import { monthShort } from '@teacher/i18n/names';
import { errorHaptic, successHaptic } from '@teacher/motion/haptics';
import { PressableScale } from '@teacher/motion/pressable-scale';
import { useAuthStore } from '@teacher/stores/auth-store';
import { spacing, useStyles, useTheme } from '@teacher/theme';

/** Teacher remarks about a student: newest first, add with a sheet, delete your own after a confirm. */
export function RemarksSection({ studentId }: { studentId: number }) {
  const t = useT();
  const locale = useLocale();
  const styles = useStyles(createStyles);
  const user = useAuthStore((state) => state.user);
  const query = useStudentRemarks(studentId);
  const remove = useDeleteRemark(studentId);
  const [sheetOpen, setSheetOpen] = useState(false);

  const confirmDelete = (remark: Remark) => {
    Alert.alert(t('remarks.deleteTitle'), t('remarks.deleteMessage'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('remarks.delete'),
        style: 'destructive',
        // Tier-1 guard: the native Alert button stays tappable.
        onPress: () => {
          if (remove.isPending) return;
          remove.mutate(remark.id, {
            onSuccess: () => successHaptic(),
            onError: () => {
              errorHaptic();
              Alert.alert(t('remarks.deleteFailed'));
            },
          });
        },
      },
    ]);
  };

  const remarks = query.data;

  return (
    <View style={styles.section}>
      <View style={styles.header}>
        <Text variant="title" style={styles.title}>
          {t('remarks.title')}
        </Text>
        <Button label={t('remarks.add')} icon="add" size="sm" variant="secondary" onPress={() => setSheetOpen(true)} />
      </View>

      {query.isPending ? (
        <SkeletonList count={2} />
      ) : !remarks ? (
        <Card>
          <ErrorState error={query.error} onRetry={() => void query.refetch()} />
        </Card>
      ) : remarks.length === 0 ? (
        <Text variant="caption">{t('remarks.empty')}</Text>
      ) : (
        <View style={styles.list}>
          {remarks.map((remark) => (
            <RemarkCard
              key={remark.id}
              remark={remark}
              meta={[remark.teacherName ? t('remarks.by', { name: remark.teacherName }) : null, formatRemarkDate(remark.createdAt, (m) => monthShort(locale, m)) || null].filter(Boolean).join(' · ')}
              onDelete={canDeleteRemark(remark, user) ? () => confirmDelete(remark) : null}
              deleting={remove.isPending}
            />
          ))}
        </View>
      )}

      <AddRemarkSheet studentId={studentId} visible={sheetOpen} onClose={() => setSheetOpen(false)} />
    </View>
  );
}

function RemarkCard({ remark, meta, onDelete, deleting }: { remark: Remark; meta: string; onDelete: (() => void) | null; deleting: boolean }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  return (
    <Card style={styles.remarkCard}>
      <View style={styles.remarkTop}>
        <Badge label={t(`remarks.kind.${remark.kind}`)} tone={kindTone(remark.kind)} />
        <View style={styles.spacer} />
        {onDelete ? (
          <PressableScale accessibilityRole="button" accessibilityLabel={t('remarks.delete')} hitSlop={8} style={styles.deleteButton} onPress={onDelete} disabled={deleting}>
            <Ionicons name="trash-outline" size={18} color={colors.muted} />
          </PressableScale>
        ) : null}
      </View>
      <Text>{remark.text}</Text>
      {meta ? <Text variant="caption">{meta}</Text> : null}
    </Card>
  );
}

const QUICK_REMARKS: Record<RemarkKind, readonly string[]> = {
  positive: ['Great class participation', 'Consistent homework', 'Helped classmates', 'Improved test performance'],
  concern: ['Homework incomplete', 'Needs focus in class', 'Arrived late', 'Uniform / discipline reminder'],
  note: ['Spoke with student', 'Parent follow-up requested', 'Extra practice assigned'],
};

function AddRemarkSheet({ studentId, visible, onClose }: { studentId: number; visible: boolean; onClose: () => void }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const add = useAddRemark(studentId);
  const [kind, setKind] = useState<RemarkKind>('note');
  const [text, setText] = useState('');
  const [failed, setFailed] = useState(false);

  const applyPreset = (preset: string) => {
    setText((prev) => {
      const trimmed = prev.trim();
      if (!trimmed) return preset;
      if (trimmed.toLowerCase().includes(preset.toLowerCase())) return prev;
      const combined = `${trimmed}. ${preset}`;
      return combined.length <= REMARK_MAX_LENGTH ? combined : prev;
    });
  };

  const close = () => {
    setText('');
    setKind('note');
    setFailed(false);
    onClose();
  };

  const save = () => {
    setFailed(false);
    add.mutate(
      { kind, text: text.trim() },
      {
        onSuccess: () => {
          successHaptic();
          close();
        },
        onError: () => {
          errorHaptic();
          setFailed(true);
        },
      },
    );
  };

  const left = remainingChars(text);

  return (
    <BottomSheet visible={visible} onClose={close} title={t('remarks.add')}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.sheetBody}>
        <View style={styles.kinds} accessibilityRole="radiogroup" accessibilityLabel={t('remarks.kindLabel')}>
          {REMARK_KINDS.map((option) => (
            <ChoiceChip key={option} label={t(`remarks.kind.${option}`)} selected={kind === option} onPress={() => setKind(option)} />
          ))}
        </View>
        <View style={styles.presets}>
          {QUICK_REMARKS[kind].map((preset) => (
            <ChoiceChip
              key={preset}
              label={preset}
              selected={text.toLowerCase().includes(preset.toLowerCase())}
              onPress={() => applyPreset(preset)}
            />
          ))}
        </View>
        <TextArea
          label={t('remarks.textLabel')}
          placeholder={t('remarks.textPlaceholder')}
          value={text}
          onChangeText={setText}
          maxLength={REMARK_MAX_LENGTH}
          hint={t('remarks.counter', { count: text.length, max: REMARK_MAX_LENGTH })}
          hintTone={left <= 20 ? 'danger' : 'normal'}
        />
        {failed ? (
          <Text variant="caption" color="danger">
            {t('remarks.saveFailed')}
          </Text>
        ) : null}
        <Button label={t('remarks.save')} fullWidth loading={add.isPending} disabled={!canSubmitRemark(text)} onPress={save} />
      </KeyboardAvoidingView>
    </BottomSheet>
  );
}

const createStyles = () =>
  StyleSheet.create({
    section: { gap: spacing.md },
    header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md },
    title: { fontSize: 18 },
    list: { gap: spacing.md },
    remarkCard: { gap: spacing.sm, padding: spacing.lg },
    remarkTop: { flexDirection: 'row', alignItems: 'center' },
    spacer: { flex: 1 },
    deleteButton: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
    sheetBody: { gap: spacing.lg },
    kinds: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
    presets: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  });

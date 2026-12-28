import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import type { ComponentProps } from 'react';
import { Alert, StyleSheet, View } from 'react-native';

import { CollapsingScreen } from '@teacher/components/collapsing-screen';
import { BackButton } from '@teacher/components/ui/app-header';
import { ErrorState } from '@teacher/components/ui/error-state';
import { LoadingState } from '@teacher/components/ui/loading-state';
import { Text } from '@teacher/components/ui/text';
import { useAssignment, useDeleteAssignment } from '@teacher/features/assignments/hooks';
import { useLocale, useT } from '@teacher/i18n';
import { PressableScale } from '@teacher/motion/pressable-scale';
import { Reveal } from '@teacher/motion/reveal';
import { fonts, radius, useStyles, useTheme, type Theme } from '@teacher/theme';

type IoniconName = ComponentProps<typeof Ionicons>['name'];
type RowTone = 'accent' | 'neutral' | 'bad';

function formatDate(date: string | null, locale: string): string | null {
  if (!date) return null;
  const parsed = new Date(date);
  if (Number.isNaN(parsed.getTime())) return date;
  return parsed.toLocaleDateString(locale === 'hi' ? 'hi-IN' : 'en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

/** Assignment details — real data from GET /api/assignments/:id. */
export default function AssignmentDetailsScreen() {
  const router = useRouter();
  const t = useT();
  const locale = useLocale();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const params = useLocalSearchParams<{ id?: string }>();
  const id = typeof params.id === 'string' ? params.id : undefined;
  const query = useAssignment(id);
  const deleteMutation = useDeleteAssignment();
  const assignment = query.data;

  const confirmDelete = () => {
    if (!id) return;
    Alert.alert(t('assignments.details.deleteTitle'), t('assignments.details.deleteMessage'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('assignments.details.delete'),
        style: 'destructive',
        // Tier-1 guard: the native Alert button stays tappable — never
        // re-fire while the delete is in flight.
        onPress: () => {
          if (deleteMutation.isPending) return;
          deleteMutation.mutate(id, {
            onSuccess: () => (router.canGoBack() ? router.back() : router.replace('/teacher/(app)/(tabs)')),
            onError: () => Alert.alert(t('assignments.details.deleteFailed'), t('assignments.details.deleteFailedMessage')),
          });
        },
      },
    ]);
  };

  const pending = assignment ? Math.max(assignment.total_students - assignment.submitted_count, 0) : null;
  const due = formatDate(assignment?.due_date ?? null, locale);
  const maxMarks = assignment?.max_marks;

  return (
    <CollapsingScreen
      title={assignment?.title ?? t('assignments.details.title')}
      subtitle={
        assignment
          ? `${assignment.class_name}${assignment.subject_name ? ` · ${assignment.subject_name}` : ''}`
          : undefined
      }
      leading={<BackButton onBack={() => (router.canGoBack() ? router.back() : router.replace('/teacher/(app)/(tabs)'))} />}
      refreshing={query.isRefetching}
      onRefresh={() => void query.refetch()}
    >
      {query.isPending ? (
        <LoadingState />
      ) : query.isError || !assignment ? (
        <ErrorState error={query.error} onRetry={() => void query.refetch()} />
      ) : (
        <>
          <Reveal index={0} style={styles.card}>
            <View style={styles.metaRow}>
              <View style={[styles.metaIcon, { backgroundColor: colors.divider }]}>
                <Ionicons name="calendar" size={18} color={colors.muted} />
              </View>
              <Text style={styles.metaText}>{due ? t('assignments.due', { date: due }) : t('assignments.noDue')}</Text>
            </View>
            {assignment.status === 'draft' || assignment.status === 'closed' ? (
              <View style={styles.metaRow}>
                <View style={[styles.metaIcon, { backgroundColor: colors.divider }]}>
                  <Ionicons name="information-circle" size={18} color={colors.muted} />
                </View>
                <Text style={styles.metaText}>{t(assignment.status === 'draft' ? 'assignments.status.draft' : 'assignments.status.closed')}</Text>
              </View>
            ) : null}
            {maxMarks !== null && maxMarks !== undefined ? (
              <View style={styles.metaRow}>
                <View style={[styles.metaIcon, { backgroundColor: colors.divider }]}>
                  <Ionicons name="ribbon" size={18} color={colors.muted} />
                </View>
                <Text style={styles.metaText}>{t('assignments.details.maxMarks', { marks: Number(maxMarks) })}</Text>
              </View>
            ) : null}
            {assignment.description ? (
              <View style={styles.description}>
                <Text variant="label">{t('assignments.details.instructions')}</Text>
                <Text variant="caption" style={styles.descriptionText}>
                  {assignment.description}
                </Text>
              </View>
            ) : null}
          </Reveal>

          <Reveal index={1} style={styles.counts}>
            <View style={styles.countCard}>
              <Text tabular style={[styles.countNumber, { color: colors.accentInk }]}>
                {assignment.submitted_count}
              </Text>
              <Text variant="caption">{t('assignments.details.submitted')}</Text>
            </View>
            <View style={styles.countCard}>
              <Text tabular style={styles.countNumber}>
                {pending}
              </Text>
              <Text variant="caption">{t('assignments.details.pending')}</Text>
            </View>
          </Reveal>

          <Reveal index={2} style={styles.menu}>
            <ActionRow
              icon="people"
              tone="accent"
              label={t('assignments.details.viewSubmissions')}
              onPress={() => router.push({ pathname: '/teacher/(app)/assignments/submissions', params: { id } } as never)}
            />
            <ActionRow
              icon="pencil"
              tone="neutral"
              label={t('assignments.details.edit')}
              onPress={() => router.push({ pathname: '/teacher/(app)/assignments/create', params: { id } } as never)}
            />
            <ActionRow icon="trash" tone="bad" label={t('assignments.details.delete')} onPress={confirmDelete} />
          </Reveal>
        </>
      )}
    </CollapsingScreen>
  );
}

function ActionRow({ icon, tone, label, onPress }: { icon: IoniconName; tone: RowTone; label: string; onPress: () => void }) {
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const tint = {
    accent: { bg: colors.accentTint, fg: colors.accentInk },
    neutral: { bg: colors.divider, fg: colors.muted },
    bad: { bg: colors.badBg, fg: colors.badFg },
  }[tone];
  return (
    <PressableScale accessibilityRole="button" scaleTo={0.985} onPress={onPress} style={styles.row}>
      <View style={styles.rowLeft}>
        <View style={[styles.rowIcon, { backgroundColor: tint.bg }]}>
          <Ionicons name={icon} size={18} color={tint.fg} />
        </View>
        <Text style={[styles.rowLabel, tone === 'bad' && { color: colors.badFg }]}>{label}</Text>
      </View>
      <Ionicons name="chevron-forward" size={18} color={colors.faint} />
    </PressableScale>
  );
}

const createStyles = ({ colors, shadow }: Theme) =>
  StyleSheet.create({
    card: { backgroundColor: colors.card, borderRadius: radius.card, padding: 18, gap: 14, ...shadow.card },
    metaRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    metaIcon: { width: 40, height: 40, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
    metaText: { ...fonts.medium, fontSize: 15, flex: 1 },
    description: { gap: 4, paddingTop: 12, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
    descriptionText: { fontSize: 14, lineHeight: 21 },
    counts: { flexDirection: 'row', gap: 12 },
    countCard: { flex: 1, padding: 16, borderRadius: radius.card, gap: 2, backgroundColor: colors.card, ...shadow.card },
    countNumber: { ...fonts.bold, fontSize: 28, lineHeight: 32 },
    menu: { gap: 12 },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      padding: 14,
      minHeight: 64,
      backgroundColor: colors.card,
      borderRadius: radius.card,
      ...shadow.card,
    },
    rowLeft: { flexDirection: 'row', alignItems: 'center', gap: 14, flex: 1 },
    rowIcon: { width: 40, height: 40, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
    rowLabel: { ...fonts.semibold, fontSize: 16 },
  });

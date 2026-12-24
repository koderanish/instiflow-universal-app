import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';
import Animated, { LinearTransition } from 'react-native-reanimated';

import { CollapsingScreen } from '@teacher/components/collapsing-screen';
import { BackButton, Badge, ChoiceChip, EmptyState, ErrorState, SkeletonList, Text } from '@teacher/components/ui';
import { useLeaveRequests, useReviewLeave } from '@teacher/features/leave/hooks';
import { LeaveSheet } from '@teacher/features/leave/leave-sheet';
import { countPending, daysInRange, filterByTab, formatDateRange, statusTone, type LeaveRequest, type LeaveTab } from '@teacher/features/leave/model';
import { useLocale, useT } from '@teacher/i18n';
import { monthShort } from '@teacher/i18n/names';
import { errorHaptic, successHaptic } from '@teacher/motion/haptics';
import { enterRise } from '@teacher/motion/presets';
import { PressableScale } from '@teacher/motion/pressable-scale';
import { fonts, radius, spacing, useStyles, useTheme, type Theme } from '@teacher/theme';

/** Student leave requests: a Pending / Reviewed split, tap a card to read it and decide. */
export default function LeaveScreen() {
  const router = useRouter();
  const t = useT();
  const styles = useStyles(createStyles);
  const query = useLeaveRequests();
  const review = useReviewLeave();
  const [tab, setTab] = useState<LeaveTab>('pending');
  const [selectedId, setSelectedId] = useState<number | null>(null);

  const all = query.data;
  const visible = useMemo(() => filterByTab(all ?? [], tab), [all, tab]);
  const pendingCount = countPending(all);
  const selected = useMemo(() => (all ?? []).find((item) => item.id === selectedId) ?? null, [all, selectedId]);

  const onReview = (id: number, status: 'approved' | 'rejected', remark: string | null) => {
    // Tier-1 guard: the sheet closes at once, so a second tap before unmount
    // must not fire a second review.
    if (review.isPending) return;
    setSelectedId(null);
    review.mutate(
      { id, status, remark },
      {
        onSuccess: () => successHaptic(),
        onError: () => {
          errorHaptic();
          Alert.alert(t('leave.reviewFailed'));
        },
      },
    );
  };

  return (
    <CollapsingScreen title={t('leave.title')} leading={<BackButton onBack={() => router.back()} />} refreshing={query.isRefetching} onRefresh={() => void query.refetch()}>
      <View style={styles.tabs} accessibilityRole="radiogroup">
        <ChoiceChip label={pendingCount > 0 ? `${t('leave.tab.pending')} (${pendingCount})` : t('leave.tab.pending')} selected={tab === 'pending'} onPress={() => setTab('pending')} />
        <ChoiceChip label={t('leave.tab.reviewed')} selected={tab === 'reviewed'} onPress={() => setTab('reviewed')} />
      </View>

      {query.isPending ? (
        <SkeletonList count={4} label={t('leave.loading')} />
      ) : query.isError && !all ? (
        <ErrorState error={query.error} onRetry={() => void query.refetch()} />
      ) : visible.length === 0 ? (
        <EmptyState
          icon={tab === 'pending' ? 'checkmark-done-outline' : 'document-text-outline'}
          title={tab === 'pending' ? t('leave.emptyPendingTitle') : t('leave.emptyReviewedTitle')}
          message={tab === 'pending' ? t('leave.emptyPendingMessage') : t('leave.emptyReviewedMessage')}
        />
      ) : (
        <View style={styles.list}>
          {visible.map((item, index) => (
            <Animated.View key={item.id} entering={enterRise(Math.min(index, 6))} layout={LinearTransition.duration(220)}>
              <LeaveCard item={item} onPress={() => setSelectedId(item.id)} />
            </Animated.View>
          ))}
        </View>
      )}

      <LeaveSheet item={selected} onClose={() => setSelectedId(null)} onReview={onReview} busy={review.isPending} />
    </CollapsingScreen>
  );
}

function LeaveCard({ item, onPress }: { item: LeaveRequest; onPress: () => void }) {
  const t = useT();
  const locale = useLocale();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const name = item.studentName || t('leave.studentFallback');
  const range = formatDateRange(item.fromDate, item.toDate, (m) => monthShort(locale, m));
  const days = daysInRange(item.fromDate, item.toDate);

  return (
    <PressableScale accessibilityRole="button" accessibilityLabel={name} scaleTo={0.985} style={styles.card} onPress={onPress}>
      <View style={styles.cardTop}>
        <View style={styles.cardText}>
          <Text variant="label" numberOfLines={1}>
            {name}
          </Text>
          <Text variant="caption" numberOfLines={1}>
            {[item.className, `${range} · ${t('leave.days', { count: days })}`].filter(Boolean).join(' · ')}
          </Text>
        </View>
        <Badge label={t(`leave.status.${item.status}`)} tone={statusTone(item.status)} />
      </View>
      <View style={styles.reasonRow}>
        <Text variant="caption" numberOfLines={2} style={styles.reason}>
          {item.reason ?? t('leave.noReason')}
        </Text>
        <Ionicons name="chevron-forward" size={16} color={colors.faint} />
      </View>
    </PressableScale>
  );
}

const createStyles = ({ colors, shadow }: Theme) =>
  StyleSheet.create({
    tabs: { flexDirection: 'row', gap: spacing.sm, marginBottom: spacing.lg },
    list: { gap: spacing.md },
    card: { backgroundColor: colors.card, borderRadius: radius.card, padding: spacing.lg, gap: spacing.md, ...shadow.card },
    cardTop: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
    cardText: { flex: 1, gap: 2 },
    reasonRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
    reason: { flex: 1, ...fonts.body },
  });

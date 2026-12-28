import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';
import Animated, { LinearTransition } from 'react-native-reanimated';

import { canUseTeacherFeature } from '@teacher/access';
import { CollapsingScreen } from '@teacher/components/collapsing-screen';
import { FieldInput } from '@teacher/components/form/field-input';
import {
  BackButton,
  Badge,
  Button,
  Card,
  ChoiceChip,
  DatePicker,
  EmptyState,
  ErrorState,
  SkeletonList,
  Text,
} from '@teacher/components/ui';
import {
  useApplyLeave,
  useLeaveRequests,
  useMyLeaveRequests,
  useReviewLeave,
} from '@teacher/features/leave/hooks';
import { LeaveSheet } from '@teacher/features/leave/leave-sheet';
import {
  countPending,
  daysInRange,
  filterByTab,
  formatDateRange,
  leaveTypeLabel,
  statusTone,
  type LeaveRequest,
  type LeaveTab,
  type MyLeaveRequest,
} from '@teacher/features/leave/model';
import { useLocale, useT } from '@teacher/i18n';
import { monthShort } from '@teacher/i18n/names';
import { errorHaptic, successHaptic } from '@teacher/motion/haptics';
import { enterRise, layoutTransition } from '@teacher/motion/presets';
import { PressableScale } from '@teacher/motion/pressable-scale';
import { useAuthStore } from '@teacher/stores/auth-store';
import { fonts, radius, spacing, useStyles, useTheme, type Theme } from '@teacher/theme';

const LEAVE_TYPES = [
  { value: 'casual_leave', label: 'leave.typeCasual' },
  { value: 'sick_leave', label: 'leave.typeSick' },
  { value: 'other', label: 'leave.typeOther' },
] as const;

const toISODate = (date: Date): string =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

/**
 * Leave: apply for my own leave and see its status first; student leave
 * review below it, only when the account may review student leave.
 */
export default function LeaveScreen() {
  const router = useRouter();
  const t = useT();
  const styles = useStyles(createStyles);
  const user = useAuthStore((state) => state.user);
  const canReviewStudents = canUseTeacherFeature(user, 'studentLeave');
  const myQuery = useMyLeaveRequests();
  const apply = useApplyLeave();

  const [from, setFrom] = useState<Date | null>(null);
  const [to, setTo] = useState<Date | null>(null);
  const [leaveType, setLeaveType] = useState<string>('casual_leave');
  const [reason, setReason] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  const submit = () => {
    if (apply.isPending) return;
    if (!from || !to) {
      setFormError(t('leave.checkDates'));
      return;
    }
    if (toISODate(to) < toISODate(from)) {
      setFormError(t('leave.checkOrder'));
      return;
    }
    if (!reason.trim()) {
      setFormError(t('leave.checkReason'));
      return;
    }
    setFormError(null);
    apply.mutate(
      {
        leaveType,
        fromDate: toISODate(from),
        toDate: toISODate(to),
        reason: reason.trim(),
      },
      {
        onSuccess: () => {
          successHaptic();
          setFrom(null);
          setTo(null);
          setReason('');
          Alert.alert(t('leave.appliedTitle'), t('leave.appliedMessage'));
        },
        onError: () => {
          errorHaptic();
          Alert.alert(t('leave.applyFailed'));
        },
      },
    );
  };

  return (
    <CollapsingScreen
      title={t('leave.myTitle')}
      leading={
        <BackButton
          onBack={() =>
            router.canGoBack() ? router.back() : router.replace('/teacher/(app)/(tabs)')
          }
        />
      }
      refreshing={myQuery.isRefetching}
      onRefresh={() => void myQuery.refetch()}
    >
      <Card>
        <View style={styles.form}>
          <Text variant="title">{t('leave.apply')}</Text>
          <View style={styles.dateRow}>
            <View style={styles.dateField}>
              <DatePicker label={t('leave.from')} value={from} onChange={setFrom} />
            </View>
            <View style={styles.dateField}>
              <DatePicker label={t('leave.to')} value={to} onChange={setTo} />
            </View>
          </View>
          <Text variant="label">{t('leave.type')}</Text>
          <View style={styles.tabs} accessibilityRole="radiogroup">
            {LEAVE_TYPES.map((option) => (
              <ChoiceChip
                key={option.value}
                label={t(option.label)}
                selected={leaveType === option.value}
                onPress={() => setLeaveType(option.value)}
              />
            ))}
          </View>
          <FieldInput
            label={t('leave.reason')}
            value={reason}
            onChangeText={setReason}
            placeholder={t('leave.reasonPlaceholderMine')}
            multiline
            minHeight={72}
          />
          {formError ? (
            <Text variant="caption" color="danger">
              {formError}
            </Text>
          ) : null}
          <Button
            label={apply.isPending ? t('leave.applying') : t('leave.applyButton')}
            onPress={submit}
            loading={apply.isPending}
            disabled={apply.isPending}
            fullWidth
          />
        </View>
      </Card>

      {myQuery.isPending ? (
        <SkeletonList count={2} label={t('leave.loading')} />
      ) : myQuery.isError && !myQuery.data ? (
        <ErrorState error={myQuery.error} onRetry={() => void myQuery.refetch()} />
      ) : (myQuery.data ?? []).length === 0 ? (
        <EmptyState
          icon="document-text-outline"
          title={t('leave.myEmptyTitle')}
          message={t('leave.myEmptyMessage')}
        />
      ) : (
        <View style={styles.list}>
          {(myQuery.data ?? []).map((item) => (
            <MyLeaveCard key={item.id} item={item} />
          ))}
        </View>
      )}

      {canReviewStudents ? <StudentLeaveSection /> : null}
    </CollapsingScreen>
  );
}

function MyLeaveCard({ item }: { item: MyLeaveRequest }) {
  const t = useT();
  const locale = useLocale();
  const styles = useStyles(createStyles);
  const range = formatDateRange(item.fromDate, item.toDate, (m) => monthShort(locale, m));
  const days = daysInRange(item.fromDate, item.toDate);
  const type = leaveTypeLabel(item.leaveType);
  return (
    <View style={styles.card}>
      <View style={styles.cardTop}>
        <View style={styles.cardText}>
          <Text variant="label" numberOfLines={1}>
            {type ?? t('leave.myTitle')}
          </Text>
          <Text variant="caption" numberOfLines={1}>
            {`${range} · ${t('leave.days', { count: days })}`}
          </Text>
        </View>
        <Badge label={t(`leave.status.${item.status}`)} tone={statusTone(item.status)} />
      </View>
      <Text variant="caption" numberOfLines={2} style={styles.reason}>
        {item.remark ?? item.reason ?? t('leave.noReason')}
      </Text>
    </View>
  );
}

/** Student leave requests: a Pending / Reviewed split, tap a card to decide. */
function StudentLeaveSection() {
  const t = useT();
  const styles = useStyles(createStyles);
  const query = useLeaveRequests();
  const review = useReviewLeave();
  const [tab, setTab] = useState<LeaveTab>('pending');
  const [selectedId, setSelectedId] = useState<number | null>(null);

  const all = query.data;
  const visible = useMemo(() => filterByTab(all ?? [], tab), [all, tab]);
  const pendingCount = countPending(all);
  const selected = useMemo(
    () => (all ?? []).find((item) => item.id === selectedId) ?? null,
    [all, selectedId],
  );

  const onReview = (id: number, status: 'approved' | 'rejected', remark: string | null) => {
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
    <View>
      <Text variant="title" style={styles.sectionTitle}>
        {t('leave.studentTitle')}
      </Text>
      <View style={styles.tabs} accessibilityRole="radiogroup">
        <ChoiceChip
          label={pendingCount > 0 ? `${t('leave.tab.pending')} (${pendingCount})` : t('leave.tab.pending')}
          selected={tab === 'pending'}
          onPress={() => setTab('pending')}
        />
        <ChoiceChip
          label={t('leave.tab.reviewed')}
          selected={tab === 'reviewed'}
          onPress={() => setTab('reviewed')}
        />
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
            <Animated.View key={item.id} entering={enterRise(Math.min(index, 6))} layout={layoutTransition}>
              <LeaveCard item={item} onPress={() => setSelectedId(item.id)} />
            </Animated.View>
          ))}
        </View>
      )}

      <LeaveSheet item={selected} onClose={() => setSelectedId(null)} onReview={onReview} busy={review.isPending} />
    </View>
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
    form: { gap: spacing.md },
    dateRow: { flexDirection: 'row', gap: spacing.md },
    dateField: { flex: 1 },
    sectionTitle: { marginTop: spacing.xl, marginBottom: spacing.md },
    tabs: { flexDirection: 'row', gap: spacing.sm, marginBottom: spacing.lg, flexWrap: 'wrap' },
    list: { gap: spacing.md },
    card: { backgroundColor: colors.card, borderRadius: radius.card, padding: spacing.lg, gap: spacing.md, ...shadow.card },
    cardTop: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
    cardText: { flex: 1, gap: 2 },
    reasonRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
    reason: { flex: 1, ...fonts.body },
  });

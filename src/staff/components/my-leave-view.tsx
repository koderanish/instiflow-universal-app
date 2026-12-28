import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { View } from 'react-native';

import { staffApi } from '@staff/api/services';
import { Screen } from '@staff/components/screen';
import {
  AppText,
  Button,
  Card,
  Chip,
  ErrorBanner,
  IconTile,
  Loading,
  Row,
  SegmentedControl,
  TextField,
} from '@staff/components/ui';
import { friendlyError, isNotFound } from '@staff/lib/errors';
import { leaveRangeError, todayYmd } from '@staff/lib/leave-dates';
import { useAuthStore } from '@staff/stores/auth-store';
import { formatDateRange, leaveTypeLabel } from '@teacher/features/leave/model';

const LEAVE_TYPES: { value: string; label: string }[] = [
  { value: 'casual', label: 'Casual' },
  { value: 'sick', label: 'Sick' },
  { value: 'earned', label: 'Earned' },
  { value: 'other', label: 'Other' },
];

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/**
 * My Leave for staff-shell roles (Driver first). Same backend contract as
 * the Teacher app; only own leave is shown, apply is one honest submit.
 */
export function MyLeaveView() {
  const queryClient = useQueryClient();
  const user = useAuthStore((s) => s.user);
  const myIds = [user?.id, user?.employee?.id].filter(
    (id): id is number => typeof id === 'number' && Number.isFinite(id),
  );
  const leave = useQuery({
    queryKey: ['staff', 'my-leave'],
    queryFn: () => staffApi.myLeave(myIds),
    retry: false,
  });

  const [leaveType, setLeaveType] = useState<string>('casual');
  const [fromDate, setFromDate] = useState(todayYmd());
  const [toDate, setToDate] = useState(todayYmd());
  const [reason, setReason] = useState('');
  const [sent, setSent] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const mutation = useMutation({
    mutationFn: () =>
      staffApi.applyLeave({
        leaveType,
        fromDate: fromDate.trim(),
        toDate: toDate.trim(),
        reason: reason.trim(),
      }),
    onSuccess: () => {
      setSent(true);
      setReason('');
      void queryClient.invalidateQueries({ queryKey: ['staff', 'my-leave'] });
    },
  });

  const submit = () => {
    if (mutation.isPending) return;
    const rangeError = leaveRangeError(fromDate, toDate);
    if (rangeError) return setFormError(rangeError);
    if (reason.trim().length < 3) return setFormError('Write a short reason.');
    setFormError(null);
    setSent(false);
    mutation.mutate();
  };

  const rows = leave.data ?? [];

  return (
    <Screen refreshing={leave.isRefetching} onRefresh={() => void leave.refetch()}>
      <AppText variant="display" style={{ fontSize: 32, lineHeight: 36 }}>
        My Leave
      </AppText>
      <AppText muted style={{ fontSize: 14 }}>
        Apply for leave. The school office approves it.
      </AppText>

      {sent ? (
        <Card>
          <Row>
            <IconTile name="checkmark" tone="good" />
            <View style={{ flex: 1 }}>
              <AppText variant="heading">Leave applied</AppText>
              <AppText variant="caption" style={{ marginTop: 2 }}>
                Waiting for school approval.
              </AppText>
            </View>
          </Row>
        </Card>
      ) : null}
      {formError ? <ErrorBanner message={formError} /> : null}
      {mutation.isError ? (
        <ErrorBanner
          message={
            isNotFound(mutation.error)
              ? 'Leave is not set up yet. Please ask the school office.'
              : friendlyError(mutation.error, 'Could not apply for leave. Please try again.')
          }
        />
      ) : null}

      <SegmentedControl options={LEAVE_TYPES} value={leaveType} onChange={setLeaveType} />
      <TextField
        label="First day (YYYY-MM-DD)"
        value={fromDate}
        onChangeText={setFromDate}
        placeholder="2026-12-29"
        autoCapitalize="none"
      />
      <TextField
        label="Last day (YYYY-MM-DD)"
        value={toDate}
        onChangeText={setToDate}
        placeholder="2026-12-29"
        autoCapitalize="none"
      />
      <TextField
        label="Reason"
        value={reason}
        onChangeText={setReason}
        placeholder="Family work, fever..."
        multiline
      />
      <Button label="Apply for leave" loading={mutation.isPending} onPress={submit} />

      <AppText variant="label" style={{ marginTop: 8 }}>
        My applications
      </AppText>
      {leave.isLoading ? (
        <Card>
          <Loading />
        </Card>
      ) : leave.isError ? (
        isNotFound(leave.error) ? (
          <Card>
            <AppText variant="heading">Leave not set up yet</AppText>
            <AppText variant="caption" style={{ marginTop: 2 }}>
              Your applications will show here when this is set up.
            </AppText>
          </Card>
        ) : (
          <View style={{ gap: 12 }}>
            <ErrorBanner message={friendlyError(leave.error)} />
            <Button label="Try again" tone="outline" onPress={() => void leave.refetch()} />
          </View>
        )
      ) : rows.length === 0 ? (
        <Card>
          <AppText variant="heading">No leave applied yet</AppText>
          <AppText variant="caption" style={{ marginTop: 2 }}>
            Your applications will show here.
          </AppText>
        </Card>
      ) : (
        rows.map((row) => (
          <Card key={row.id} style={{ paddingVertical: 14 }}>
            <Row style={{ justifyContent: 'space-between', alignItems: 'center' }}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <AppText variant="heading" numberOfLines={1}>
                  {formatDateRange(row.fromDate, row.toDate, (m) => MONTHS[m - 1] ?? '') ||
                    row.fromDate}
                </AppText>
                <AppText variant="caption" numberOfLines={2} style={{ marginTop: 2 }}>
                  {[leaveTypeLabel(row.leaveType), row.reason, row.remark]
                    .filter(Boolean)
                    .join(' · ') || 'Leave'}
                </AppText>
              </View>
              <Chip
                label={
                  row.status === 'approved'
                    ? 'Approved'
                    : row.status === 'rejected'
                      ? 'Rejected'
                      : 'Pending'
                }
                tone={row.status === 'approved' ? 'good' : row.status === 'rejected' ? 'bad' : 'warn'}
              />
            </Row>
          </Card>
        ))
      )}
    </Screen>
  );
}

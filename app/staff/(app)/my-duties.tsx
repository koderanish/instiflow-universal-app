import { Ionicons } from '@expo/vector-icons';
import { useMemo, useState } from 'react';
import { View } from 'react-native';

import { AppText, Button, Card, Chip, ErrorBanner, Loading, Row, SegmentedControl } from '@staff/components/ui';
import { Screen } from '@staff/components/screen';
import { useAcceptDuty, useMyDuties } from '@staff/features/staff/hooks';
import { friendlyError } from '@staff/lib/errors';
import { useTheme } from '@staff/theme';
import type { DutyStatus, MyDuty } from '@staff/types/staff';

type Filter = 'active' | 'completed' | 'all';

const STATUS_META: Record<DutyStatus, { label: string; tone: 'neutral' | 'good' | 'warn' | 'bad' }> = {
  assigned: { label: 'Assigned', tone: 'warn' },
  accepted: { label: 'Accepted', tone: 'neutral' },
  completed: { label: 'Completed', tone: 'good' },
  cancelled: { label: 'Cancelled', tone: 'bad' },
};

const formatDate = (iso: string): string => {
  const [y, m, day] = iso.slice(0, 10).split('-').map(Number);
  if (!y || !m || !day) return iso;
  const d = new Date(y, m - 1, day);
  return d.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });
};

const formatTimeRange = (d: MyDuty): string | null => {
  const s = d.start_time?.slice(0, 5);
  const e = d.end_time?.slice(0, 5);
  if (s && e) return `${s} – ${e}`;
  return s || e || null;
};

const allowanceAmount = (d: MyDuty): number => {
  const stamped = Number(d.allowance ?? 0);
  if (d.status === 'completed' || stamped > 0) return stamped;
  return Number(d.expected_allowance ?? 0);
};

export default function MyDutiesScreen() {
  const { colors } = useTheme();
  const query = useMyDuties();
  const accept = useAcceptDuty();
  const [filter, setFilter] = useState<Filter>('active');
  const [acceptingId, setAcceptingId] = useState<number | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const duties = useMemo(() => query.data ?? [], [query.data]);
  const visible = useMemo(() => {
    if (filter === 'active') return duties.filter((d) => d.status === 'assigned' || d.status === 'accepted');
    if (filter === 'completed') return duties.filter((d) => d.status === 'completed');
    return duties;
  }, [duties, filter]);

  const earnedTotal = useMemo(
    () => duties.filter((d) => d.status === 'completed').reduce((sum, d) => sum + (Number(d.allowance) || 0), 0),
    [duties],
  );

  const onAccept = async (id: number) => {
    setAcceptingId(id);
    setActionError(null);
    try {
      await accept.mutateAsync(id);
    } catch (err) {
      setActionError(friendlyError(err));
    } finally {
      setAcceptingId(null);
    }
  };

  return (
    <Screen refreshing={query.isRefetching} onRefresh={() => void query.refetch()}>
      <AppText variant="display" style={{ fontSize: 32, lineHeight: 36 }}>
        My Duties
      </AppText>
      <AppText muted style={{ marginTop: 4, fontSize: 14 }}>
        {earnedTotal > 0
          ? `Assigned duties · ₹${earnedTotal.toLocaleString('en-IN')} earned`
          : 'Duties assigned to you by school admin'}
      </AppText>

      <View style={{ marginTop: 12 }}>
        <SegmentedControl<Filter>
          options={[
            { value: 'active', label: 'Active' },
            { value: 'completed', label: 'Done' },
            { value: 'all', label: 'All' },
          ]}
          value={filter}
          onChange={setFilter}
        />
      </View>

      {actionError ? (
        <View style={{ marginTop: 10 }}>
          <ErrorBanner message={actionError} />
        </View>
      ) : null}

      <View style={{ marginTop: 12 }}>
        {query.isPending ? (
          <Loading />
        ) : query.isError ? (
          <ErrorBanner message={friendlyError(query.error)} />
        ) : visible.length === 0 ? (
          <Card>
            <AppText style={{ fontSize: 16 }}>
              {filter === 'active' ? 'No active duties' : filter === 'completed' ? 'No completed duties yet' : 'No duties assigned yet'}
            </AppText>
            <AppText muted style={{ marginTop: 4, fontSize: 14 }}>
              Duties assigned by the school admin will show up here.
            </AppText>
          </Card>
        ) : (
          visible.map((duty) => {
            const meta = STATUS_META[duty.status] ?? STATUS_META.assigned;
            const time = formatTimeRange(duty);
            const amt = allowanceAmount(duty);
            return (
              <Card key={duty.id} style={{ marginTop: 10, gap: 8 }}>
                <Row style={{ justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 }}>
                  <View style={{ flex: 1, gap: 2 }}>
                    <AppText style={{ fontSize: 17 }} numberOfLines={2}>
                      {duty.duty_label || duty.duty_type}
                    </AppText>
                    <AppText muted style={{ fontSize: 13 }}>
                      {[formatDate(duty.duty_date), time].filter(Boolean).join(' · ')}
                    </AppText>
                  </View>
                  <Chip label={meta.label} tone={meta.tone} />
                </Row>

                {duty.location ? (
                  <Row style={{ gap: 6 }}>
                    <Ionicons name="location-outline" size={15} color={colors.faint} />
                    <AppText muted style={{ fontSize: 13, flex: 1 }}>
                      {duty.location}
                    </AppText>
                  </Row>
                ) : null}

                {duty.notes ? (
                  <AppText muted style={{ fontSize: 13 }}>
                    {duty.notes}
                  </AppText>
                ) : null}

                {amt > 0 ? (
                  <Row style={{ gap: 6 }}>
                    <Ionicons name="wallet-outline" size={15} color={colors.faint} />
                    <AppText muted style={{ fontSize: 13 }}>
                      {duty.status === 'completed'
                        ? `₹${amt.toLocaleString('en-IN')} allowance earned`
                        : `₹${amt.toLocaleString('en-IN')} allowance on completion`}
                    </AppText>
                  </Row>
                ) : null}

                {duty.status === 'assigned' ? (
                  <View style={{ marginTop: 4 }}>
                    <Button
                      label="Accept duty"
                      icon="checkmark-circle"
                      loading={acceptingId === duty.id}
                      onPress={() => void onAccept(duty.id)}
                    />
                  </View>
                ) : null}
              </Card>
            );
          })
        )}
      </View>
    </Screen>
  );
}

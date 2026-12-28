import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { CollapsingScreen } from '@teacher/components/collapsing-screen';
import { BackButton } from '@teacher/components/ui/app-header';
import { Badge } from '@teacher/components/ui/badge';
import { Button } from '@teacher/components/ui/button';
import { Card } from '@teacher/components/ui/card';
import { EmptyState } from '@teacher/components/ui/empty-state';
import { ErrorState } from '@teacher/components/ui/error-state';
import { SkeletonList } from '@teacher/components/ui/skeleton';
import { Text } from '@teacher/components/ui/text';
import type { DutyStatus, MyDuty } from '@teacher/api/services/duties.service';
import { useAcceptDuty, useMyDuties, useMyDutyWallet } from '@teacher/features/duties/hooks';
import { PressableScale } from '@teacher/motion/pressable-scale';
import { Reveal } from '@teacher/motion/reveal';
import { fonts, radius, spacing, useStyles, useTheme, type Theme } from '@teacher/theme';

type Filter = 'active' | 'completed' | 'all';

const STATUS_META: Record<DutyStatus, { label: string; tone: 'neutral' | 'success' | 'warning' | 'danger' }> = {
  assigned: { label: 'Assigned', tone: 'warning' },
  accepted: { label: 'Accepted', tone: 'neutral' },
  completed: { label: 'Completed', tone: 'success' },
  cancelled: { label: 'Cancelled', tone: 'danger' },
};

const inr = (n: number): string => `₹${Number(n || 0).toLocaleString('en-IN')}`;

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

export default function TeacherDutiesScreen() {
  const router = useRouter();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const query = useMyDuties();
  const walletQuery = useMyDutyWallet();
  const accept = useAcceptDuty();
  const [filter, setFilter] = useState<Filter>('active');
  const [acceptingId, setAcceptingId] = useState<number | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const duties = useMemo(() => query.data ?? [], [query.data]);
  const wallet = walletQuery.data;
  const payoutById = useMemo(() => {
    const map = new Map<number, string>();
    for (const e of wallet?.entries ?? []) map.set(e.id, e.payout_status);
    return map;
  }, [wallet]);

  const visible = useMemo(() => {
    if (filter === 'active') return duties.filter((d) => d.status === 'assigned' || d.status === 'accepted');
    if (filter === 'completed') return duties.filter((d) => d.status === 'completed');
    return duties;
  }, [duties, filter]);

  const onAccept = async (id: number) => {
    setAcceptingId(id);
    setActionError(null);
    try {
      await accept.mutateAsync(id);
    } catch (err) {
      setActionError('Could not accept duty. Please try again.');
    } finally {
      setAcceptingId(null);
    }
  };

  const onRefresh = () => {
    void query.refetch();
    void walletQuery.refetch();
  };

  return (
    <CollapsingScreen
      title="My Duties"
      subtitle="Duties & payroll-linked allowance wallet"
      leading={<BackButton onBack={() => (router.canGoBack() ? router.back() : router.replace('/teacher/(app)/(tabs)'))} />}
      refreshing={query.isRefetching || walletQuery.isRefetching}
      onRefresh={onRefresh}
    >
      <View style={styles.walletCard}>
        <View style={styles.walletHead}>
          <View>
            <Text variant="caption" style={styles.walletLabel}>
              DUTY WALLET
            </Text>
            <Text style={styles.walletHero} tabular>
              {wallet ? inr(wallet.pending_payout ?? 0) : '₹—'}
            </Text>
            <Text variant="caption">Pending payroll payout</Text>
          </View>
          <View style={styles.walletIcon}>
            <Ionicons name="wallet" size={20} color={colors.accent} />
          </View>
        </View>
        <View style={styles.walletTiles}>
          <View style={[styles.walletTile, { backgroundColor: colors.goodBg }]}>
            <Text style={[styles.walletTileVal, { color: colors.goodFg }]} tabular>
              {wallet ? inr(wallet.paid ?? 0) : '₹—'}
            </Text>
            <Text variant="caption" style={{ color: colors.goodFg }}>
              Paid
            </Text>
          </View>
          <View style={[styles.walletTile, { backgroundColor: colors.warnBg }]}>
            <Text style={[styles.walletTileVal, { color: colors.warnFg }]} tabular>
              {wallet ? inr(wallet.upcoming ?? 0) : '₹—'}
            </Text>
            <Text variant="caption" style={{ color: colors.warnFg }}>
              Upcoming
            </Text>
          </View>
          <View style={[styles.walletTile, { backgroundColor: colors.bg }]}>
            <Text style={[styles.walletTileVal, { color: colors.ink }]} tabular>
              {wallet ? inr(wallet.earned ?? 0) : '₹—'}
            </Text>
            <Text variant="caption">Earned</Text>
          </View>
        </View>
      </View>

      {walletQuery.isError && !wallet ? (
        <PressableScale accessibilityRole="alert" onPress={() => void walletQuery.refetch()} style={styles.walletError}>
          <Text variant="caption" style={{ color: colors.badFg }}>
            Could not load duty wallet — Try again
          </Text>
        </PressableScale>
      ) : null}

      <View style={styles.filterRow}>
        {([
          { key: 'active', label: 'Active' },
          { key: 'completed', label: 'Done' },
          { key: 'all', label: 'All' },
        ] as const).map((tab) => {
          const active = filter === tab.key;
          return (
            <PressableScale
              key={tab.key}
              accessibilityRole="button"
              onPress={() => setFilter(tab.key)}
              scaleTo={0.97}
              style={[
                styles.filterPill,
                active ? { backgroundColor: colors.ink } : { backgroundColor: colors.card, borderColor: colors.border, borderWidth: 1 },
              ]}
            >
              <Text variant="caption" style={{ color: active ? colors.bg : colors.ink, fontWeight: '600' }}>
                {tab.label}
              </Text>
            </PressableScale>
          );
        })}
      </View>

      {actionError ? (
        <Card>
          <Text variant="caption" style={{ color: colors.badFg }}>
            {actionError}
          </Text>
        </Card>
      ) : null}

      {query.isPending ? (
        <SkeletonList count={3} label="Loading duties" />
      ) : query.isError ? (
        <Card>
          <ErrorState error={query.error} onRetry={() => void query.refetch()} />
        </Card>
      ) : visible.length === 0 ? (
        <Card>
          <EmptyState
            icon="clipboard-outline"
            title={filter === 'active' ? 'No active duties' : filter === 'completed' ? 'No completed duties yet' : 'No duties assigned yet'}
            message="Duties assigned by the school admin will show up here."
          />
        </Card>
      ) : (
        <View style={styles.list}>
          {visible.map((duty, i) => {
            const meta = STATUS_META[duty.status] ?? STATUS_META.assigned;
            const time = formatTimeRange(duty);
            const amt = allowanceAmount(duty);
            const payout = payoutById.get(duty.id);
            return (
              <Reveal key={duty.id} index={i}>
                <View style={styles.rowCard}>
                  <View style={styles.rowHead}>
                    <View style={styles.rowMain}>
                      <Text variant="label" numberOfLines={2}>
                        {duty.duty_label || duty.duty_type}
                      </Text>
                      <Text variant="caption">
                        {[formatDate(duty.duty_date), time].filter(Boolean).join(' · ')}
                      </Text>
                    </View>
                    <Badge label={meta.label} tone={meta.tone} />
                  </View>

                  {duty.location ? (
                    <View style={styles.metaRow}>
                      <Ionicons name="location-outline" size={14} color={colors.faint} />
                      <Text variant="caption" style={styles.metaText}>
                        {duty.location}
                      </Text>
                    </View>
                  ) : null}

                  {duty.notes ? (
                    <Text variant="caption">{duty.notes}</Text>
                  ) : null}

                  {amt > 0 ? (
                    <View style={styles.metaRow}>
                      <Ionicons name="wallet-outline" size={14} color={colors.faint} />
                      <Text variant="caption" tabular>
                        {duty.status === 'completed'
                          ? `${inr(amt)} · ${payout === 'paid' ? 'Paid in payroll' : 'Pending payroll payout'}`
                          : `${inr(amt)} allowance on completion`}
                      </Text>
                    </View>
                  ) : null}

                  {duty.status === 'assigned' ? (
                    <View style={styles.rowFoot}>
                      <Button
                        label="Accept duty"
                        loading={acceptingId === duty.id}
                        onPress={() => void onAccept(duty.id)}
                      />
                    </View>
                  ) : null}
                </View>
              </Reveal>
            );
          })}
        </View>
      )}
    </CollapsingScreen>
  );
}

const createStyles = ({ colors, shadow }: Theme) =>
  StyleSheet.create({
    walletCard: {
      padding: spacing.lg,
      backgroundColor: colors.card,
      borderRadius: radius.card,
      gap: spacing.md,
      ...shadow.card,
    },
    walletHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    walletLabel: { fontWeight: '700', letterSpacing: 0.6 },
    walletHero: { ...fonts.semibold, fontSize: 26, lineHeight: 32, color: colors.ink, marginTop: 2 },
    walletIcon: {
      width: 42,
      height: 42,
      borderRadius: 14,
      backgroundColor: colors.bg,
      alignItems: 'center',
      justifyContent: 'center',
    },
    walletTiles: { flexDirection: 'row', gap: spacing.sm },
    walletTile: { flex: 1, borderRadius: 14, paddingHorizontal: spacing.sm + 2, paddingVertical: spacing.sm },
    walletTileVal: { ...fonts.semibold, fontSize: 15, lineHeight: 20 },
    filterRow: { flexDirection: 'row', gap: spacing.sm },
    walletError: { paddingHorizontal: spacing.md, paddingVertical: spacing.sm, borderRadius: radius.md, backgroundColor: colors.badBg },
    filterPill: { paddingHorizontal: spacing.md + 2, paddingVertical: spacing.xs + 3, borderRadius: 999 },
    list: { gap: spacing.md },
    rowCard: { padding: spacing.md + 2, backgroundColor: colors.card, borderRadius: radius.card, gap: spacing.xs + 2, ...shadow.card },
    rowHead: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
    rowMain: { flex: 1, gap: 2 },
    metaRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    metaText: { flex: 1 },
    rowFoot: { marginTop: spacing.xs },
  });

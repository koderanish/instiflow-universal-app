import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import {
  adminErrorMessage,
  fetchObject,
  fetchRows,
  formatMoney,
  pickNumber,
  pickText,
  postRecord,
  type AdminRecord,
} from '@admin/api';
import { fetchCollectRows } from '@admin/dues';
import { AppHeader } from '@teacher/components/ui/app-header';
import { Button } from '@teacher/components/ui/button';
import { Card } from '@teacher/components/ui/card';
import { EmptyState } from '@teacher/components/ui/empty-state';
import { ErrorState } from '@teacher/components/ui/error-state';
import { Input } from '@teacher/components/ui/input';
import { Screen } from '@teacher/components/ui/screen';
import { SearchInput } from '@teacher/components/ui/search-input';
import { SkeletonList } from '@teacher/components/ui/skeleton';
import { Text } from '@teacher/components/ui/text';
import { spacing, useStyles, useTheme, type Theme } from '@teacher/theme';
import { todayIST } from '@teacher/utils/date-ist';

const METHODS = [
  { key: 'cash', label: 'Cash' },
  { key: 'upi', label: 'UPI' },
  { key: 'bank_transfer', label: 'Bank' },
  { key: 'cheque', label: 'Cheque' },
  { key: 'card', label: 'Card' },
] as const;

/**
 * Collect fees: pick a pending fee, enter amount + mode, receipt stays on
 * screen until Done — same rule as the web receipt screen.
 */
export default function AdminCollectScreen() {
  const router = useRouter();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<AdminRecord | null>(null);
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState<string>('cash');
  const [reference, setReference] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<AdminRecord | null>(null);

  // Canonical dues (fee-engine + legacy, balance > 0): the same source
  // behind the dashboard pending total, so Collect can never say
  // "all clear" while the dashboard shows money pending.
  const fees = useQuery({
    queryKey: ['admin', 'collect', 'pending', search.trim()],
    queryFn: () => fetchCollectRows(search.trim()),
  });
  const dashboard = useQuery({
    queryKey: ['admin', 'dashboard'],
    queryFn: () => fetchObject('/dashboard'),
  });
  const dashboardPending = (() => {
    const feesObj =
      typeof dashboard.data?.fees === 'object' && dashboard.data.fees !== null
        ? (dashboard.data.fees as AdminRecord)
        : {};
    return pickNumber(feesObj, ['total_pending']);
  })();

  const rows = useMemo(() => fees.data ?? [], [fees.data]);
  const balance = selected ? pickNumber(selected, ['balance', 'total_outstanding', 'due_amount']) : null;

  const collect = useMutation({
    mutationFn: async () => {
      if (!selected) throw new Error('Choose a student fee first.');
      const value = Number(amount);
      if (!Number.isFinite(value) || value <= 0) throw new Error('Enter a valid amount.');
      if (balance !== null && value > balance) {
        throw new Error(`Amount is more than the balance ${formatMoney(balance)}.`);
      }
      if (method !== 'cash' && !reference.trim()) {
        throw new Error('Enter the payment reference for non-cash payment.');
      }
      const items = Array.isArray(selected.items)
        ? selected.items.filter(
            (item): item is AdminRecord =>
              item !== null && typeof item === 'object' && !Array.isArray(item),
          )
        : [];
      const scheduleIds = items
        .map((item) => pickNumber(item, ['id', 'schedule_id']))
        .filter((id): id is number => id !== null && id > 0);
      const studentId = pickNumber(selected, ['student_id', 'id']);
      if (scheduleIds.length > 0 && studentId) {
        return postRecord(`/fee-engine/students/${studentId}/payments`, {
          amount: value,
          method,
          payment_date: todayIST(),
          schedule_ids: scheduleIds,
          ...(reference.trim() ? { reference: reference.trim() } : {}),
        });
      }
      // Legacy fee row (no schedule): pay the oldest legacy fee item.
      const legacyFeeId = items.length > 0 ? pickNumber(items[0] ?? {}, ['invoice_id']) : null;
      if (legacyFeeId) {
        const legacyBalance = pickNumber(items[0] ?? {}, ['balance', 'due']);
        if (legacyBalance !== null && value > legacyBalance) {
          throw new Error(
            `This fee item balance is ${formatMoney(legacyBalance)}. Collect that first, then the next item.`,
          );
        }
        return postRecord(`/fees/${legacyFeeId}/payments`, {
          amount: value,
          method,
          paid_at: todayIST(),
          ...(reference.trim() ? { reference: reference.trim() } : {}),
        });
      }
      throw new Error('This fee record cannot be collected from the app. Use the web panel.');
    },
    onSuccess: async (result) => {
      setError(null);
      const receiptObject =
        typeof result.receipt === 'object' && result.receipt !== null
          ? (result.receipt as AdminRecord)
          : typeof result.payment === 'object' && result.payment !== null
            ? { ...(result.payment as AdminRecord), receipt_no: result.receiptNo }
            : result;
      setReceipt(receiptObject);
      await queryClient.invalidateQueries({ queryKey: ['admin', 'collect'] });
      await queryClient.invalidateQueries({ queryKey: ['admin', 'dues'] });
      await queryClient.invalidateQueries({ queryKey: ['admin', 'receipts'] });
      await queryClient.invalidateQueries({ queryKey: ['admin', 'dashboard'] });
    },
    onError: (caught) => setError(adminErrorMessage(caught)),
  });

  if (receipt) {
    return (
      <Screen>
        <AppHeader title="Receipt ready" />
        <Card style={styles.card}>
          <Text variant="title">
            {pickText(receipt, ['receipt_no', 'receipt_number']) ?? 'Receipt'}
          </Text>
          <Text variant="caption">
            {pickText(receipt, ['student_name']) ?? pickText(selected ?? {}, ['student_name']) ?? ''}
          </Text>
          <Text variant="label">
            Paid: {formatMoney(pickNumber(receipt, ['amount', 'amount_paid']) ?? Number(amount))}
          </Text>
          {pickNumber(receipt, ['balance_after', 'balanceAfter']) !== null ? (
            <Text variant="caption">
              Balance left: {formatMoney(pickNumber(receipt, ['balance_after', 'balanceAfter']))}
            </Text>
          ) : balance !== null ? (
            <Text variant="caption">
              Balance left: {formatMoney(Math.max(balance - Number(amount || 0), 0))}
            </Text>
          ) : null}
          <Button
            label="Done"
            fullWidth
            onPress={() => {
              setReceipt(null);
              setSelected(null);
              setAmount('');
              setReference('');
            }}
          />
        </Card>
      </Screen>
    );
  }

  return (
    <Screen refreshing={fees.isRefetching} onRefresh={() => void fees.refetch()}>
      <AppHeader
        title="Collect fees"
        subtitle="Pending fees, one tap to collect."
        onBack={() => router.back()}
      />
      <SearchInput value={search} onChangeText={setSearch} placeholder="Search student" />

      {selected ? (
        <Card style={styles.card}>
          <Text variant="title">
            {pickText(selected, ['student_name', 'full_name', 'name']) ?? 'Student'}
          </Text>
          <Text variant="caption">
            Balance: {formatMoney(balance)}
            {pickText(selected, ['class_name']) ? ` · ${pickText(selected, ['class_name'])}` : ''}
          </Text>
          <Input
            label="Amount"
            value={amount}
            onChangeText={setAmount}
            keyboardType="numeric"
            placeholder={balance !== null ? String(Math.round(balance)) : '0'}
          />
          <View style={styles.chips}>
            {METHODS.map((option) => (
              <Pressable
                key={option.key}
                accessibilityRole="button"
                accessibilityLabel={`Pay by ${option.label}`}
                onPress={() => setMethod(option.key)}
                style={[
                  styles.chip,
                  { backgroundColor: method === option.key ? colors.accentTint : colors.card },
                ]}
              >
                <Text variant="label">{option.label}</Text>
              </Pressable>
            ))}
          </View>
          {method !== 'cash' ? (
            <Input label="Reference" value={reference} onChangeText={setReference} />
          ) : null}
          {error ? (
            <Text variant="caption" color="danger">
              {error}
            </Text>
          ) : null}
          <Button
            label="Collect and give receipt"
            fullWidth
            loading={collect.isPending}
            onPress={() => collect.mutate()}
          />
          <Button label="Choose another" variant="secondary" fullWidth onPress={() => setSelected(null)} />
        </Card>
      ) : null}

      <View style={styles.list}>
        {fees.isPending ? (
          <SkeletonList />
        ) : fees.isError ? (
          <ErrorState error={fees.error} onRetry={() => void fees.refetch()} />
        ) : rows.length === 0 ? (
          !search.trim() && (dashboard.isPending || dashboard.isError || dashboardPending === null) ? (
            <Card style={styles.card}>
              <Text variant="label" numberOfLines={2}>
                Checking pending fees…
              </Text>
              <Text variant="caption" numberOfLines={3}>
                Confirming the pending total before showing all clear.
              </Text>
              <Button
                label="Try again"
                variant="secondary"
                fullWidth
                onPress={() => {
                  void fees.refetch();
                  void dashboard.refetch();
                }}
              />
            </Card>
          ) : !search.trim() && dashboardPending !== null && dashboardPending > 0 ? (
            <Card style={styles.card}>
              <Text variant="label" numberOfLines={2}>
                Pending fees could not load
              </Text>
              <Text variant="caption" numberOfLines={3}>
                Dashboard shows {formatMoney(dashboardPending)} pending, but the dues list came
                back empty. Pull down to try again.
              </Text>
              <Button label="Try again" variant="secondary" fullWidth onPress={() => void fees.refetch()} />
            </Card>
          ) : (
            <EmptyState title="All clear" message="No pending fees found." icon="checkmark-circle-outline" />
          )
        ) : (
          rows.map((row, index) => {
            const title = pickText(row, ['student_name', 'full_name', 'name']) ?? 'Student';
            const rowBalance = pickNumber(row, ['balance', 'total_outstanding', 'due_amount']);
            return (
              <Pressable
                key={pickText(row, ['id']) ?? `${title}-${index}`}
                accessibilityRole="button"
                accessibilityLabel={`Collect from ${title}`}
                onPress={() => {
                  setSelected(row);
                  setAmount(rowBalance !== null ? String(Math.round(rowBalance)) : '');
                  setError(null);
                }}
              >
                <Card style={styles.rowCard}>
                  <View style={styles.rowText}>
                    <Text variant="label" numberOfLines={2}>
                      {title}
                    </Text>
                    <Text variant="caption" numberOfLines={2}>
                      {[
                        pickText(row, ['admission_no']),
                        pickText(row, ['class_name']),
                        pickText(row, ['section']),
                        pickText(row, ['due_date', 'earliest_due']),
                        pickText(row, ['status']),
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </Text>
                  </View>
                  <Text
                    variant="label"
                    tabular
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    minimumFontScale={0.8}
                    style={styles.amount}
                  >
                    {formatMoney(rowBalance)}
                  </Text>
                </Card>
              </Pressable>
            );
          })
        )}
      </View>
    </Screen>
  );
}

const createStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    card: { gap: spacing.md, marginTop: spacing.lg },
    chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
    chip: {
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 999,
      paddingHorizontal: spacing.lg,
      paddingVertical: spacing.sm,
    },
    list: { marginTop: spacing.lg, gap: spacing.md, paddingBottom: spacing.xxl },
    rowCard: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
    rowText: { flex: 1, flexShrink: 1, minWidth: 0, gap: 2 },
    amount: { flexShrink: 1, maxWidth: '45%', textAlign: 'right' },
  });

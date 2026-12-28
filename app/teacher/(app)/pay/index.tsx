import { useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { Share, StyleSheet, View } from 'react-native';

import { CollapsingScreen } from '@teacher/components/collapsing-screen';
import { BackButton } from '@teacher/components/ui/app-header';
import { Badge } from '@teacher/components/ui/badge';
import { Button } from '@teacher/components/ui/button';
import { Card } from '@teacher/components/ui/card';
import { EmptyState } from '@teacher/components/ui/empty-state';
import { ErrorState } from '@teacher/components/ui/error-state';
import { SkeletonList } from '@teacher/components/ui/skeleton';
import { Text } from '@teacher/components/ui/text';
import { useMyPay } from '@teacher/features/pay/hooks';
import { useT } from '@teacher/i18n';
import { PressableScale } from '@teacher/motion/pressable-scale';
import { Reveal } from '@teacher/motion/reveal';
import { radius, spacing, useStyles, type Theme } from '@teacher/theme';
import type { MyPayslip } from '@teacher/types/models';

const num = (v: string | number | null | undefined): number | null => {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};

const inr = (n: number): string => `₹${n.toLocaleString('en-IN')}`;

/** Plain-text slip shared through the OS sheet (same shape as panel slips). */
function slipText(slip: MyPayslip, title: string, paidLabel: string): string {
  const lines = (slip.breakdown?.lines ?? []).map(
    (l) => `  ${l.label}: ${l.amount < 0 ? '-' : '+'}₹${Math.abs(l.amount).toLocaleString('en-IN')}`
  );
  return [
    title,
    `${slip.month ?? ''}`,
    `${slip.name ?? ''}`,
    `Status: ${paidLabel}`,
    ...lines,
    `Net: ₹${Number(slip.netPay ?? 0).toLocaleString('en-IN')}`,
    `Paid: ${paidLabel}`,
  ].join('\n');
}

/**
 * My Pay — the teacher's own salary slips, every status, newest first.
 * Read-only mirror of the payroll the school generated; Paid means the
 * school marked it paid, anything else is still in their pipeline.
 */
export default function PayScreen() {
  const router = useRouter();
  const t = useT();
  const styles = useStyles(createStyles);
  const query = useMyPay();
  const [openId, setOpenId] = useState<string | null>(null);

  const slips = useMemo(() => query.data ?? [], [query.data]);

  const share = async (slip: MyPayslip) => {
    const paid = String(slip.status).toLowerCase() === 'paid' ? t('pay.paid') : t('pay.unpaid');
    try {
      await Share.share({ message: slipText(slip, t('pay.shareTitle'), paid), title: t('pay.shareTitle') });
    } catch {
      // Dismissed — nothing to do.
    }
  };

  return (
    <CollapsingScreen
      title={t('pay.title')}
      subtitle={t('pay.subtitle')}
      leading={<BackButton onBack={() => (router.canGoBack() ? router.back() : router.replace('/teacher/(app)/(tabs)'))} />}
      refreshing={query.isRefetching}
      onRefresh={() => void query.refetch()}
    >
      {query.isPending ? (
        <SkeletonList count={3} label={t('common.loading')} />
      ) : query.isError ? (
        <Card>
          <ErrorState error={query.error} onRetry={() => void query.refetch()} />
        </Card>
      ) : slips.length === 0 ? (
        <Card>
          <EmptyState icon="wallet-outline" title={t('pay.empty')} message={t('pay.emptyHint')} />
        </Card>
      ) : (
        <View style={styles.list}>
          {slips.map((slip, i) => {
            const paid = String(slip.status).toLowerCase() === 'paid';
            const net = num(slip.netPay);
            const isOpen = openId === slip.id;
            const bd = slip.breakdown;
            return (
              <Reveal key={slip.id} index={i}>
                <View style={styles.rowCard}>
                  <PressableScale
                    scaleTo={0.985}
                    style={styles.rowHead}
                    onPress={() => setOpenId(isOpen ? null : slip.id)}
                    accessibilityRole="button"
                    accessibilityState={{ expanded: isOpen }}
                  >
                    <View style={styles.rowMain}>
                      <Text variant="label" numberOfLines={1}>
                        {slip.month || t('pay.title')}
                      </Text>
                      <Text variant="caption" tabular>
                        {net !== null ? inr(net) : '—'}
                      </Text>
                    </View>
                    <Badge label={paid ? t('pay.paid') : t('pay.unpaid')} tone={paid ? 'success' : 'neutral'} />
                  </PressableScale>
                  {isOpen ? (
                    <View style={styles.detail}>
                      {bd?.workingDays !== undefined || bd?.paidDays !== undefined ? (
                        <Text variant="caption" tabular>
                          {t('pay.workSummary', { paid: bd?.paidDays ?? '?', total: bd?.workingDays ?? '?' })}
                        </Text>
                      ) : null}
                      <Text variant="caption" style={styles.sectionLabel}>
                        {t('pay.breakdown')}
                      </Text>
                      {(bd?.lines ?? []).map((line, li) => (
                        <View key={li} style={styles.lineRow}>
                          <Text variant="caption" numberOfLines={2} style={styles.lineLabel}>
                            {line.label}
                          </Text>
                          <Text variant="caption" tabular>
                            {line.amount < 0 ? '−' : '+'}₹{Math.abs(line.amount).toLocaleString('en-IN')}
                          </Text>
                        </View>
                      ))}
                      {(bd?.lines ?? []).length === 0 ? (
                        <Text variant="caption">{t('pay.emptyHint')}</Text>
                      ) : null}
                      <View style={styles.rowFoot}>
                        <Button label={t('pay.share')} variant="secondary" onPress={() => void share(slip)} />
                      </View>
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
    list: { gap: spacing.md },
    rowCard: { padding: spacing.md + 2, backgroundColor: colors.card, borderRadius: radius.card, ...shadow.card },
    rowHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
    rowMain: { flex: 1, gap: 2 },
    detail: { gap: spacing.xs, marginTop: spacing.sm, paddingTop: spacing.sm, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
    sectionLabel: { fontWeight: '600', textTransform: 'uppercase', letterSpacing: 0.6 },
    lineRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
    lineLabel: { flex: 1 },
    rowFoot: { flexDirection: 'row', justifyContent: 'flex-end', marginTop: spacing.xs },
  });

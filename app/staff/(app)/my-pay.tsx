import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { Share, View } from 'react-native';

import { AppText, Button, Card, Chip, ErrorBanner, Loading, Row } from '@staff/components/ui';
import { Screen } from '@staff/components/screen';
import { useMyPay } from '@staff/features/staff/hooks';
import { friendlyError } from '@staff/lib/errors';
import { PressableScale } from '@staff/motion/pressable-scale';
import { useTheme } from '@staff/theme';
import type { MyPayslip } from '@staff/types/staff';

const num = (v: string | number | null | undefined): number | null => {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};

const inr = (n: number): string => `₹${n.toLocaleString('en-IN')}`;

/** Plain-text slip shared through the OS sheet. */
function slipText(slip: MyPayslip, paidLabel: string): string {
  const lines = (slip.breakdown?.lines ?? []).map(
    (l) => `  ${l.label}: ${l.amount < 0 ? '-' : '+'}₹${Math.abs(l.amount).toLocaleString('en-IN')}`
  );
  return [
    'Salary slip',
    `${slip.month ?? ''}`,
    `${slip.name ?? ''}`,
    `Status: ${slip.status}`,
    ...lines,
    `Net: ₹${Number(slip.netPay ?? 0).toLocaleString('en-IN')}`,
    `Paid: ${paidLabel}`,
  ].join('\n');
}

/**
 * My Pay — the staff member's own salary slips, every status, newest first.
 * Read-only mirror of the payroll the school generated.
 */
export default function MyPayScreen() {
  const { colors } = useTheme();
  const query = useMyPay();
  const [openId, setOpenId] = useState<string | null>(null);

  const slips = query.data ?? [];

  const share = async (slip: MyPayslip) => {
    const paid = String(slip.status).toLowerCase() === 'paid' ? 'Yes' : 'Not yet';
    try {
      await Share.share({ message: slipText(slip, paid) });
    } catch {
      // Dismissed — nothing to do.
    }
  };

  return (
    <Screen refreshing={query.isRefetching} onRefresh={() => void query.refetch()}>
      <AppText variant="display" style={{ fontSize: 32, lineHeight: 36 }}>
        My Pay
      </AppText>
      <AppText muted style={{ marginTop: 4, fontSize: 14 }}>
        Salary slips from your school
      </AppText>

      <View style={{ marginTop: 12 }}>
        {query.isPending ? (
          <Loading />
        ) : query.isError || !query.data ? (
          <ErrorBanner message={friendlyError(query.error)} />
        ) : slips.length === 0 ? (
          <Card>
            <AppText style={{ fontSize: 16 }}>No salary slips yet</AppText>
            <AppText muted style={{ marginTop: 4, fontSize: 14 }}>
              Slips appear here once the school generates payroll for you.
            </AppText>
          </Card>
        ) : (
          slips.map((slip) => {
            const paid = String(slip.status).toLowerCase() === 'paid';
            const net = num(slip.netPay);
            const isOpen = openId === slip.id;
            const bd = slip.breakdown;
            return (
              <Card key={slip.id} style={{ marginTop: 10 }}>
                <PressableScale
                  accessibilityRole="button"
                  accessibilityState={{ expanded: isOpen }}
                  onPress={() => setOpenId(isOpen ? null : slip.id)}
                  scaleTo={0.985}
                  style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}
                >
                  <View style={{ flex: 1, gap: 2 }}>
                    <AppText numberOfLines={1} style={{ fontSize: 17 }}>
                      {slip.month || 'Salary slip'}
                    </AppText>
                    <AppText muted style={{ fontSize: 14 }}>
                      {net !== null ? inr(net) : '—'}
                    </AppText>
                  </View>
                  <Chip label={paid ? 'Paid' : 'Not yet'} tone={paid ? 'good' : 'neutral'} />
                  <Ionicons name={isOpen ? 'chevron-up' : 'chevron-down'} size={18} color={colors.faint} />
                </PressableScale>
                {isOpen ? (
                  <View style={{ marginTop: 10, gap: 6 }}>
                    {(bd?.workingDays !== undefined || bd?.paidDays !== undefined) && (
                      <AppText muted style={{ fontSize: 13 }}>
                        {`${bd?.paidDays ?? '?'} paid of ${bd?.workingDays ?? '?'} working days`}
                      </AppText>
                    )}
                    <AppText style={{ fontSize: 13, textTransform: 'uppercase', letterSpacing: 0.6 }}>
                      Breakdown
                    </AppText>
                    {(bd?.lines ?? []).map((line, li) => (
                      <Row key={li} style={{ justifyContent: 'space-between' }}>
                        <AppText style={{ flex: 1, fontSize: 14 }} numberOfLines={2}>
                          {line.label}
                        </AppText>
                        <AppText style={{ fontSize: 14 }}>
                          {line.amount < 0 ? '−' : '+'}₹{Math.abs(line.amount).toLocaleString('en-IN')}
                        </AppText>
                      </Row>
                    ))}
                    {(bd?.lines ?? []).length === 0 && (
                      <AppText muted style={{ fontSize: 13 }}>
                        Detailed breakdown appears on engine-generated slips.
                      </AppText>
                    )}
                    <View style={{ marginTop: 4 }}>
                      <Button label="Share payslip" onPress={() => void share(slip)} />
                    </View>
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

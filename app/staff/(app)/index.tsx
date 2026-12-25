import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { AppText, BrandRow, Button, Card, Chip, ErrorBanner, IconTile, Loading, Row } from '@staff/components/ui';
import { Screen } from '@staff/components/screen';
import { useActiveTrip, useMyAttendance, useMyDuties, useMyDutyWallet, useMyRoute } from '@staff/features/staff/hooks';
import { firstName, formatClock, greeting, longDate } from '@staff/lib/dates';
import { friendlyError, isNotFound } from '@staff/lib/errors';
import { isDriver, roleLabel } from '@staff/lib/roles';
import { summarize } from '@staff/lib/summary';
import { PressableScale } from '@staff/motion/pressable-scale';
import { useAuthStore } from '@staff/stores/auth-store';
import { startTrip } from '@staff/tracking/trip';
import { fonts, useTheme } from '@staff/theme';

const START_ERRORS = {
  unsupported: 'Trips can only be started from the phone app.',
  foreground_denied: 'Location permission is needed to share the bus. Allow it in Settings and try again.',
  background_denied: 'Choose "Allow all the time" for location, so the bus stays visible with the screen off.',
  failed: 'Could not start the trip. Please try again.',
} as const;

function CheckInCard() {
  const attendance = useMyAttendance();
  if (attendance.isLoading) return <Card><Loading /></Card>;
  if (attendance.isError) {
    const unlinked = isNotFound(attendance.error);
    return (
      <Card>
        <Row>
          <IconTile name="alert-circle" tone="bad" />
          <View style={{ flex: 1 }}>
            <AppText variant="heading">{unlinked ? 'Attendance not set up' : 'Could not load'}</AppText>
            <AppText variant="caption" style={{ marginTop: 2 }}>
              {unlinked ? friendlyError(attendance.error) : 'Pull down or reopen the app to try again.'}
            </AppText>
          </View>
        </Row>
      </Card>
    );
  }
  const today = attendance.data?.today;
  const done = Boolean(today?.check_in);
  return (
    <Card>
      <Row>
        <IconTile name={done ? 'checkmark' : 'time'} tone={done ? 'good' : 'accent'} />
        <View style={{ flex: 1 }}>
          <AppText variant="heading">{done ? `Checked in at ${formatClock(today?.check_in)}` : 'Not checked in yet'}</AppText>
          <AppText variant="caption" style={{ marginTop: 2 }}>
            {today?.check_out ? `Checked out at ${formatClock(today.check_out)}` : done ? 'Scan again at the gate when you leave' : 'Scan the gate QR when you arrive'}
          </AppText>
        </View>
      </Row>
    </Card>
  );
}

function DriverRoute() {
  const route = useMyRoute(true);
  const { trip } = useActiveTrip();
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (route.isLoading) return <Card><Loading /></Card>;
  if (route.isError || !route.data) {
    return (
      <Card>
        <AppText variant="heading">{isNotFound(route.error) ? 'No route assigned yet' : 'Could not load your route'}</AppText>
        <AppText variant="caption" style={{ marginTop: 4 }}>
          {isNotFound(route.error) ? 'Ask the school admin to assign you a route.' : friendlyError(route.error)}
        </AppText>
      </Card>
    );
  }
  const r = route.data;

  const start = async () => {
    setStarting(true);
    setError(null);
    const result = await startTrip(r.routeId);
    setStarting(false);
    if (!result.ok) return setError(START_ERRORS[result.reason]);
    router.push('/staff/trip');
  };

  return (
    <Card style={{ gap: 6 }}>
      <Row style={{ justifyContent: 'space-between' }}>
        <AppText variant="label">Your route</AppText>
        {r.startTime ? <Chip label={`Morning run · ${formatClock(r.startTime)}`} /> : null}
      </Row>
      <AppText variant="title" style={{ marginTop: 6 }}>
        {r.name}
      </AppText>
      <AppText muted>
        {[r.vehicle, r.stops?.length ? `${r.stops.length} stops` : null, `${r.students} students`].filter(Boolean).join(' · ')}
      </AppText>
      {error ? <View style={{ marginTop: 10 }}><ErrorBanner message={error} /></View> : null}
      <View style={{ marginTop: 16, gap: 12 }}>
        {trip ? (
          <Button label="Resume trip" icon="play" height={64} onPress={() => router.push('/staff/trip')} />
        ) : (
          <Button label="Start trip" icon="play" height={64} loading={starting} onPress={start} />
        )}
        <AppText variant="caption" style={{ textAlign: 'center' }}>
          Start once, then just drive. Parents see your bus live.
        </AppText>
      </View>
    </Card>
  );
}

function StaffSummary() {
  const attendance = useMyAttendance();
  const days = attendance.data?.days ?? [];
  const s = summarize(days);
  const { colors } = useTheme();
  const tiles = [
    { label: 'Present', n: s.present, bg: colors.goodBg, fg: colors.goodFg },
    { label: 'Late', n: s.late, bg: colors.warnBg, fg: colors.warnFg },
    { label: 'Absent', n: s.absent, bg: colors.badBg, fg: colors.badFg },
  ];
  return (
    <Card>
      <AppText variant="label">This month</AppText>
      <Row style={{ marginTop: 12, gap: 10 }}>
        {tiles.map((t) => (
          <View key={t.label} style={{ flex: 1, backgroundColor: t.bg, borderRadius: 20, paddingHorizontal: 14, paddingVertical: 12 }}>
            <AppText style={{ fontSize: 22, lineHeight: 28, color: t.fg, fontFamily: 'HankenGrotesk_700Bold' }}>{t.n}</AppText>
            <AppText variant="caption" style={{ color: t.fg, fontFamily: 'HankenGrotesk_600SemiBold' }}>
              {t.label}
            </AppText>
          </View>
        ))}
      </Row>
    </Card>
  );
}

function DutiesPreviewCard() {
  const duties = useMyDuties();
  const active = (duties.data ?? []).filter((d) => d.status === 'assigned' || d.status === 'accepted');
  const next = active[0];
  if (!next) return null;
  const pendingCount = active.filter((d) => d.status === 'assigned').length;
  return (
    <Card>
      <PressableScale
        accessibilityRole="button"
        accessibilityLabel="View my duties"
        onPress={() => router.push('/staff/my-duties')}
        scaleTo={0.985}
      >
        <Row style={{ justifyContent: 'space-between', alignItems: 'center' }}>
          <Row style={{ flex: 1 }}>
            <IconTile name="clipboard" tone={pendingCount > 0 ? 'accent' : 'good'} />
            <View style={{ flex: 1 }}>
              <AppText variant="heading" numberOfLines={1}>
                {next.duty_label || next.duty_type}
              </AppText>
              <AppText variant="caption" style={{ marginTop: 2 }} numberOfLines={1}>
                {[next.duty_date, next.location, active.length > 1 ? `+${active.length - 1} more` : null]
                  .filter(Boolean)
                  .join(' · ')}
              </AppText>
            </View>
          </Row>
          <Chip label={pendingCount > 0 ? `${pendingCount} new` : `${active.length} active`} tone={pendingCount > 0 ? 'warn' : 'neutral'} />
        </Row>
      </PressableScale>
    </Card>
  );
}

export default function TodayScreen() {
  const { colors } = useTheme();
  const user = useAuthStore((s) => s.user);
  const driver = isDriver(user);
  const now = new Date();
  const attendance = useMyAttendance();
  const route = useMyRoute(driver);
  const duties = useMyDuties();
  const wallet = useMyDutyWallet();
  const name = firstName(attendance.data?.employee.name ?? user?.full_name);
  const refreshing = attendance.isRefetching || duties.isRefetching || wallet.isRefetching || (driver && route.isRefetching);
  const walletBalance = Number(wallet.data?.pending_payout ?? 0);

  const onRefresh = () => {
    void attendance.refetch();
    void duties.refetch();
    void wallet.refetch();
    if (driver) void route.refetch();
  };

  return (
    <Screen refreshing={refreshing} onRefresh={onRefresh}>
      <BrandRow
        right={
          <PressableScale
            accessibilityRole="button"
            accessibilityLabel="Duty wallet"
            onPress={() => router.push('/staff/my-duties')}
            scaleTo={0.96}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 6,
              paddingHorizontal: 12,
              paddingVertical: 7,
              borderRadius: 999,
              backgroundColor: colors.accentTint,
            }}
          >
            <Ionicons name="wallet" size={15} color={colors.accentInk} />
            <AppText style={{ fontSize: 13, lineHeight: 17, fontFamily: fonts.bold, color: colors.accentInk }}>
              ₹{walletBalance.toLocaleString('en-IN')}
            </AppText>
          </PressableScale>
        }
      />
      <View style={{ marginTop: 6 }}>
        <AppText variant="caption" style={{ fontSize: 14 }}>
          {longDate(now)}
        </AppText>
        <AppText variant="display" style={{ marginTop: 6 }}>
          {`${greeting(now)}${name ? `, ${name}` : ''}`}
        </AppText>
        {!driver ? (
          <View style={{ flexDirection: 'row', marginTop: 10 }}>
            <Chip label={attendance.data?.employee.designation ?? roleLabel(user)} />
          </View>
        ) : null}
      </View>
      <CheckInCard />
      <DutiesPreviewCard />
      {driver ? <DriverRoute /> : <><Button label="Scan gate QR" icon="scan" onPress={() => router.push('/staff/attendance')} /><StaffSummary /></>}
    </Screen>
  );
}

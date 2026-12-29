import { Ionicons } from '@expo/vector-icons';
import * as Location from 'expo-location';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Platform, View } from 'react-native';

import {
  AppText,
  BrandRow,
  Button,
  Card,
  Chip,
  ErrorBanner,
  IconTile,
  Loading,
  Row,
} from '@staff/components/ui';
import { Screen } from '@staff/components/screen';
import { BusAttendancePanel } from '@staff/components/attendant-views';
import { SupportTodayPanel } from '@staff/components/support-views';
import {
  useActiveTrip,
  useMyAttendance,
  useMyDuties,
  useMyDutyWallet,
  useMyRoute,
} from '@staff/features/staff/hooks';
import { firstName, formatClock, greeting, longDate } from '@staff/lib/dates';
import { friendlyError, isNotFound } from '@staff/lib/errors';
import { RoleMenu, RoleMenuTitle, type RoleMenuItem } from '@staff/components/role-menu';
import { isBusAttendant, isDriver, isSupportStaff, roleLabel } from '@staff/lib/roles';
import { supportDesignationLabel } from '@shared/auth/roles';
import { summarize } from '@staff/lib/summary';
import { PressableScale } from '@staff/motion/pressable-scale';
import { useAuthStore } from '@staff/stores/auth-store';
import { formatStopDistance, haversineKm, sharingLabel, sharingState, type Point } from '@staff/tracking/rules';
import { startTrip } from '@staff/tracking/trip';
import { fonts, useTheme } from '@staff/theme';

const START_ERRORS = {
  unsupported: 'Trips can only be started from the phone app.',
  foreground_denied:
    'Location permission is needed to share the bus. Allow it in Settings and try again.',
  background_denied:
    'Choose "Allow all the time" for location, so the bus stays visible with the screen off.',
  already_started: 'A trip is already running.',
  offline: 'No internet. Trip not started. Check your connection and try again.',
  failed: 'Could not start the trip. Please try again.',
} as const;

function CheckInCard() {
  const attendance = useMyAttendance();
  if (attendance.isLoading)
    return (
      <Card>
        <Loading />
      </Card>
    );
  if (attendance.isError) {
    const unlinked = isNotFound(attendance.error);
    return (
      <Card>
        <Row>
          <IconTile name="alert-circle" tone="bad" />
          <View style={{ flex: 1 }}>
            <AppText variant="heading">
              {unlinked ? 'Attendance not set up' : 'Could not load'}
            </AppText>
            <AppText variant="caption" style={{ marginTop: 2 }}>
              {unlinked
                ? friendlyError(attendance.error)
                : 'Pull down or reopen the app to try again.'}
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
          <AppText variant="heading">
            {done ? `Checked in at ${formatClock(today?.check_in)}` : 'Not checked in yet'}
          </AppText>
          <AppText variant="caption" style={{ marginTop: 2 }}>
            {today?.check_out
              ? `Checked out at ${formatClock(today.check_out)}`
              : done
                ? 'Scan Principal QR again when you leave'
                : 'Scan Principal QR when you arrive'}
          </AppText>
        </View>
      </Row>
    </Card>
  );
}

function DriverRoute() {
  const { colors } = useTheme();
  const route = useMyRoute(true);
  const { trip } = useActiveTrip();
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fallbackPos, setFallbackPos] = useState<Point | null>(null);

  useEffect(() => {
    if (Platform.OS === 'web' || trip?.last) return;
    let cancelled = false;
    (async () => {
      try {
        const perm = await Location.getForegroundPermissionsAsync();
        if (perm.status !== 'granted') return;
        const last = await Location.getLastKnownPositionAsync();
        if (!cancelled && last) {
          setFallbackPos({ lat: last.coords.latitude, lng: last.coords.longitude });
        }
        const cur = await Location.getCurrentPositionAsync({
          accuracy: Location.Accuracy.Balanced,
        });
        if (!cancelled && cur) {
          setFallbackPos({ lat: cur.coords.latitude, lng: cur.coords.longitude });
        }
      } catch {
        // ignore if GPS is unavailable
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [trip?.last]);

  if (route.isLoading)
    return (
      <Card>
        <Loading />
      </Card>
    );
  if (route.isError || !route.data) {
    return (
      <Card>
        <AppText variant="heading">
          {isNotFound(route.error) ? 'No route assigned yet' : 'Could not load your route'}
        </AppText>
        <AppText variant="caption" style={{ marginTop: 4 }}>
          {isNotFound(route.error)
            ? 'Ask the school admin to assign you a route.'
            : friendlyError(route.error)}
        </AppText>
      </Card>
    );
  }
  const r = route.data;
  const stops = r.stops ?? [];
  const driverPos = trip?.last ?? fallbackPos;
  const arrivedStop = stops.find((s) => s.status === 'arrived') ?? null;
  const nextStop = stops.find((s) => s.status === 'upcoming') ?? null;
  const busStopId = arrivedStop?.id ?? nextStop?.id ?? stops[0]?.id ?? null;

  const start = async () => {
    if (starting) return;
    setStarting(true);
    setError(null);
    const result = await startTrip(r.routeId);
    setStarting(false);
    if (!result.ok && result.reason !== 'already_started') {
      return setError(START_ERRORS[result.reason]);
    }
    router.push('/staff/trip');
  };

  return (
    <>
      <Card style={{ gap: 6 }}>
        <Row style={{ justifyContent: 'space-between' }}>
          <Row style={{ alignItems: 'center', gap: 6 }}>
            <Ionicons name="bus" size={15} color={colors.accentInk} />
            <AppText variant="label">Your route</AppText>
          </Row>
          {r.startTime ? <Chip label={`Morning run · ${formatClock(r.startTime)}`} /> : null}
        </Row>
        <AppText variant="title" style={{ marginTop: 6 }}>
          {r.name}
        </AppText>
        <AppText muted>
          {[r.vehicle, stops.length ? `${stops.length} stops` : null, `${r.students} students`]
            .filter(Boolean)
            .join(' · ')}
        </AppText>
        {error ? (
          <View style={{ marginTop: 10 }}>
            <ErrorBanner message={error} />
          </View>
        ) : null}
        <View style={{ marginTop: 16, gap: 12 }}>
          {trip ? (
            <Button
              label="Resume trip"
              icon="play"
              height={64}
              onPress={() => router.push('/staff/trip')}
            />
          ) : r.trip ? (
            <Button label="Resume trip" icon="play" height={64} loading={starting} onPress={start} />
          ) : (
            <Button label="Start trip" icon="play" height={64} loading={starting} onPress={start} />
          )}
          <AppText variant="caption" style={{ textAlign: 'center' }}>
            {trip
              ? sharingLabel(sharingState(trip))
              : r.trip
                ? 'Trip running. Resume to share location from this phone.'
                : 'Location sharing off. Start once, then just drive.'}
          </AppText>
        </View>
      </Card>

      {(r.studentList ?? []).length > 0 ? (
        <Card>
          <Row style={{ justifyContent: 'space-between', marginBottom: 6 }}>
            <Row style={{ alignItems: 'center', gap: 6 }}>
              <Ionicons name="people" size={15} color={colors.accentInk} />
              <AppText variant="label">Students on this route</AppText>
            </Row>
            <Chip label={`${(r.studentList ?? []).length} students`} />
          </Row>
          {(r.studentList ?? []).map((student, ix) => (
            <Row
              key={student.id ?? `${student.name}-${ix}`}
              style={{
                paddingVertical: 8,
                borderTopWidth: ix === 0 ? 0 : 1,
                borderTopColor: colors.border,
                justifyContent: 'space-between',
                gap: 10,
              }}
            >
              <AppText variant="heading" numberOfLines={1} style={{ flex: 1, fontSize: 14 }}>
                {student.name}
              </AppText>
              <AppText variant="caption" numberOfLines={1}>
                {[student.className, student.stopName].filter(Boolean).join(' · ')}
              </AppText>
            </Row>
          ))}
        </Card>
      ) : null}

      {stops.length > 0 ? (
        <Card>
          <Row style={{ justifyContent: 'space-between', marginBottom: 6 }}>
            <Row style={{ alignItems: 'center', gap: 6 }}>
              <Ionicons name="bus" size={15} color={colors.accentInk} />
              <AppText variant="label">Route stops</AppText>
            </Row>
            <Chip label={`${stops.length} stops`} />
          </Row>
          {stops.map((stop, ix) => {
            const isDeparted = stop.status === 'departed';
            const isArrived = stop.status === 'arrived';
            const isNext = nextStop?.id === stop.id;
            const showBus = busStopId === stop.id;
            const isLast = ix === stops.length - 1;
            const distKm =
              driverPos && stop.lat != null && stop.lng != null
                ? haversineKm(driverPos, { lat: stop.lat, lng: stop.lng })
                : null;
            const distLabel = isDeparted
              ? 'Left'
              : isArrived
                ? 'At stop'
                : distKm != null
                  ? formatStopDistance(distKm)
                  : stop.lat != null && stop.lng != null
                    ? 'Start trip for distance'
                    : 'No GPS pin';
            const circleBg = showBus
              ? colors.accent
              : isDeparted
                ? colors.goodBg
                : isNext
                  ? colors.accentTint
                  : colors.border;
            const circleFg = showBus
              ? colors.onAccent
              : isDeparted
                ? colors.goodFg
                : isNext
                  ? colors.accentInk
                  : colors.muted;
            return (
              <Row
                key={stop.id}
                style={{
                  paddingVertical: 10,
                  borderTopWidth: ix === 0 ? 0 : 1,
                  borderTopColor: colors.border,
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 10,
                }}
              >
                <Row style={{ flex: 1, alignItems: 'center', gap: 10 }}>
                  <View style={{ width: 30, alignItems: 'center', justifyContent: 'center' }}>
                    {ix > 0 ? (
                      <View
                        style={{
                          position: 'absolute',
                          top: -14,
                          height: 16,
                          width: 2,
                          backgroundColor: isDeparted || showBus ? colors.accent : colors.border,
                        }}
                      />
                    ) : null}
                    {!isLast ? (
                      <View
                        style={{
                          position: 'absolute',
                          bottom: -14,
                          height: 16,
                          width: 2,
                          backgroundColor: isDeparted ? colors.accent : colors.border,
                        }}
                      />
                    ) : null}
                    <View
                      style={{
                        width: showBus ? 30 : 26,
                        height: showBus ? 30 : 26,
                        borderRadius: showBus ? 15 : 13,
                        backgroundColor: circleBg,
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      {showBus ? (
                        <Ionicons name="bus" size={15} color={circleFg} />
                      ) : isDeparted ? (
                        <Ionicons name="checkmark" size={15} color={circleFg} />
                      ) : (
                        <AppText style={{ fontSize: 12, fontFamily: fonts.bold, color: circleFg }}>
                          {ix + 1}
                        </AppText>
                      )}
                    </View>
                  </View>
                  <View style={{ flex: 1 }}>
                    <AppText variant="heading" numberOfLines={1} style={{ fontSize: 14 }}>
                      {stop.name}
                    </AppText>
                    <AppText variant="caption" numberOfLines={1} style={{ marginTop: 1 }}>
                      {[stop.arrivalTime, stop.landmark].filter(Boolean).join(' · ') ||
                        'Scheduled stop'}
                    </AppText>
                  </View>
                </Row>
                <Row style={{ alignItems: 'center', gap: 4 }}>
                  {!isDeparted && distKm != null ? (
                    <Ionicons
                      name="navigate-outline"
                      size={12}
                      color={distKm <= 0.2 ? colors.goodFg : colors.accentInk}
                    />
                  ) : null}
                  <AppText
                    style={{
                      fontSize: 12,
                      fontFamily: fonts.semibold,
                      color:
                        isDeparted || (distKm != null && distKm <= 0.2)
                          ? colors.goodFg
                          : distKm != null
                            ? colors.accentInk
                            : colors.muted,
                    }}
                  >
                    {distLabel}
                  </AppText>
                </Row>
              </Row>
            );
          })}
        </Card>
      ) : null}
    </>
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
          <View
            key={t.label}
            style={{
              flex: 1,
              backgroundColor: t.bg,
              borderRadius: 20,
              paddingHorizontal: 14,
              paddingVertical: 12,
            }}
          >
            <AppText
              style={{
                fontSize: 22,
                lineHeight: 28,
                color: t.fg,
                fontFamily: 'HankenGrotesk_700Bold',
              }}
            >
              {t.n}
            </AppText>
            <AppText
              variant="caption"
              style={{ color: t.fg, fontFamily: 'HankenGrotesk_600SemiBold' }}
            >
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
  const active = (duties.data ?? []).filter(
    (d) => d.status === 'assigned' || d.status === 'accepted',
  );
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
                {[
                  next.duty_date,
                  next.location,
                  active.length > 1 ? `+${active.length - 1} more` : null,
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </AppText>
            </View>
          </Row>
          <Chip
            label={pendingCount > 0 ? `${pendingCount} new` : `${active.length} active`}
            tone={pendingCount > 0 ? 'warn' : 'neutral'}
          />
        </Row>
      </PressableScale>
    </Card>
  );
}

/**
 * Bus Attendant home: bus attendance first. No duties, wallet, classroom
 * summary or office clutter — the attendant stands at the bus door.
 */
function AttendantHome() {
  const user = useAuthStore((s) => s.user);
  const now = new Date();
  const name = firstName(user?.full_name);
  return (
    <Screen>
      <BrandRow />
      <View style={{ marginTop: 6 }}>
        <AppText variant="caption" style={{ fontSize: 14 }}>
          {longDate(now)}
        </AppText>
        <AppText variant="display" style={{ marginTop: 6 }}>
          {`${greeting(now)}${name ? `, ${name}` : ''}`}
        </AppText>
        <View style={{ flexDirection: 'row', marginTop: 10 }}>
          <Chip label="Bus attendant" />
        </View>
      </View>
      <BusAttendancePanel />
      <RoleMenuTitle>More</RoleMenuTitle>
      <RoleMenu
        items={
          [
            { label: 'My Bus', subtitle: 'Bus, route, driver and trip', icon: 'bus-outline', href: '/staff/my-bus' },
            { label: 'Students', subtitle: 'Students on this bus, stop by stop', icon: 'people-outline', href: '/staff/bus-students' },
            { label: 'Emergency Contacts', subtitle: 'School and transport contacts', icon: 'call-outline', href: '/staff/emergency-contacts' },
            { label: 'Vehicle Issue', subtitle: 'Report a bus problem', icon: 'construct-outline', href: '/staff/vehicle-issues' },
            { label: 'Safety Report', subtitle: 'Report a safety issue', icon: 'shield-outline', href: '/staff/safety-report' },
            { label: 'Scan Attendance QR', subtitle: 'Your own staff attendance', icon: 'scan-outline', href: '/staff/attendance' },
            { label: 'My Leave', subtitle: 'Apply and see approval', icon: 'calendar-outline', href: '/staff/my-leave' },
            { label: 'Notices', subtitle: 'Messages from the school', icon: 'megaphone-outline', href: '/staff/notices' },
            { label: 'My Pay', subtitle: 'Your salary slips', icon: 'wallet-outline', href: '/staff/my-pay' },
          ] as RoleMenuItem[]
        }
      />
    </Screen>
  );
}

/**
 * Support Staff home: today's duties first, then own leave, pay and
 * notices. No duty wallet, classroom summary or office menu — support
 * staff open the app to see today's work and mark it done.
 */
function SupportHome() {
  const user = useAuthStore((s) => s.user);
  const now = new Date();
  const name = firstName(user?.full_name);
  return (
    <Screen>
      <BrandRow />
      <View style={{ marginTop: 6 }}>
        <AppText variant="caption" style={{ fontSize: 14 }}>
          {longDate(now)}
        </AppText>
        <AppText variant="display" style={{ marginTop: 6 }}>
          {`${greeting(now)}${name ? `, ${name}` : ''}`}
        </AppText>
        <View style={{ flexDirection: 'row', marginTop: 10 }}>
          <Chip label={supportDesignationLabel(user)} />
        </View>
      </View>
      <CheckInCard />
      <Button
        label="Scan Attendance QR"
        icon="scan"
        onPress={() => router.push('/staff/attendance')}
      />
      <RoleMenuTitle>Today's duties</RoleMenuTitle>
      <SupportTodayPanel />
      <RoleMenuTitle>More</RoleMenuTitle>
      <RoleMenu
        items={
          [
            { label: 'My Duties', subtitle: 'Today, coming days and history', icon: 'clipboard-outline', href: '/staff/support-tasks' },
            { label: 'Report a Problem', subtitle: 'Tell the school office', icon: 'flag-outline', href: '/staff/support-reports' },
            { label: 'My Leave', subtitle: 'Apply and see approval', icon: 'calendar-outline', href: '/staff/my-leave' },
            { label: 'Notices', subtitle: 'Messages from the school', icon: 'megaphone-outline', href: '/staff/notices' },
            { label: 'My Pay', subtitle: 'Your salary slips', icon: 'wallet-outline', href: '/staff/my-pay' },
          ] as RoleMenuItem[]
        }
      />
    </Screen>
  );
}

export default function TodayScreen() {
  const { colors } = useTheme();
  const user = useAuthStore((s) => s.user);
  const driver = isDriver(user);
  const attendant = isBusAttendant(user);
  const support = isSupportStaff(user);
  const now = new Date();
  const attendantOnly = attendant && !driver && !support;
  const supportOnly = support && !driver && !attendant;
  const attendance = useMyAttendance(undefined, !attendantOnly);
  const route = useMyRoute(driver);
  const duties = useMyDuties(!attendantOnly && !supportOnly);
  const wallet = useMyDutyWallet(!attendantOnly && !supportOnly);
  const name = firstName(attendance.data?.employee.name ?? user?.full_name);
  const refreshing =
    attendance.isRefetching ||
    duties.isRefetching ||
    wallet.isRefetching ||
    (driver && route.isRefetching);
  const walletBalance = Number(wallet.data?.pending_payout ?? 0);
  if (attendantOnly) return <AttendantHome />;
  if (supportOnly) return <SupportHome />;

  const onRefresh = () => {
    void attendance.refetch();
    void duties.refetch();
    void wallet.refetch();
    void useAuthStore.getState().refreshProfile();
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
            <AppText
              style={{
                fontSize: 13,
                lineHeight: 17,
                fontFamily: fonts.bold,
                color: colors.accentInk,
              }}
            >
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
            <Chip
              label={
                support
                  ? supportDesignationLabel(user)
                  : (attendance.data?.employee.designation ?? roleLabel(user))
              }
            />
          </View>
        ) : null}
      </View>
      <CheckInCard />
      <DutiesPreviewCard />
      <Button
        label="Scan Attendance QR"
        icon="scan"
        onPress={() => router.push('/staff/attendance')}
      />
      {driver ? <DriverRoute /> : <StaffSummary />}
      {attendant ? (
        <>
          <RoleMenuTitle>Bus attendant</RoleMenuTitle>
          <RoleMenu
            items={
              [
                { label: 'Bus Attendance', subtitle: 'Pickup boarding and afternoon drop', icon: 'checkmark-circle-outline', href: '/staff/boarding' },
                { label: 'My Bus', subtitle: 'Bus, route, driver and trip', icon: 'bus-outline', href: '/staff/my-bus' },
                { label: 'Students', subtitle: 'Students on this bus, stop by stop', icon: 'people-outline', href: '/staff/bus-students' },
                { label: 'Emergency Contacts', subtitle: 'School and transport contacts', icon: 'call-outline', href: '/staff/emergency-contacts' },
                { label: 'Vehicle Issue', subtitle: 'Report a bus problem', icon: 'construct-outline', href: '/staff/vehicle-issues' },
                { label: 'Safety Report', subtitle: 'Report a safety issue', icon: 'shield-outline', href: '/staff/safety-report' },
                { label: 'My Leave', subtitle: 'Apply and see approval', icon: 'calendar-outline', href: '/staff/my-leave' },
                { label: 'Notices', subtitle: 'Messages from the school', icon: 'megaphone-outline', href: '/staff/notices' },
              ] as RoleMenuItem[]
            }
          />
        </>
      ) : null}
      {support ? (
        <>
          <RoleMenuTitle>{supportDesignationLabel(user)}</RoleMenuTitle>
          <RoleMenu
            items={
              [
                {
                  label: 'My Duties',
                  subtitle: 'Today, coming days and history',
                  icon: 'clipboard-outline',
                  href: '/staff/support-tasks',
                },
                {
                  label: 'Report a Problem',
                  subtitle: 'Tell the school office',
                  icon: 'flag-outline',
                  href: '/staff/support-reports',
                },
                {
                  label: 'My Leave',
                  subtitle: 'Apply and see approval',
                  icon: 'calendar-outline',
                  href: '/staff/my-leave',
                },
                {
                  label: 'Notices',
                  subtitle: 'Messages from the school',
                  icon: 'megaphone-outline',
                  href: '/staff/notices',
                },
                {
                  label: 'My Pay',
                  subtitle: 'Your salary slips',
                  icon: 'wallet-outline',
                  href: '/staff/my-pay',
                },
              ] as RoleMenuItem[]
            }
          />
        </>
      ) : null}
      {driver ? (
        <>
          <RoleMenuTitle>Driver</RoleMenuTitle>
          <RoleMenu
            items={
              [
                {
                  label: 'Vehicle Issues',
                  subtitle: 'Report a bus problem',
                  icon: 'construct-outline',
                  href: '/staff/vehicle-issues',
                },
                {
                  label: 'Emergency Contacts',
                  subtitle: 'School and transport contacts',
                  icon: 'call-outline',
                  href: '/staff/emergency-contacts',
                },
                {
                  label: 'Safety Report',
                  subtitle: 'Report a safety issue',
                  icon: 'shield-outline',
                  href: '/staff/safety-report',
                },
                {
                  label: 'My Leave',
                  subtitle: 'Apply and see approval',
                  icon: 'calendar-outline',
                  href: '/staff/my-leave',
                },
                {
                  label: 'Notices',
                  subtitle: 'Messages from the school',
                  icon: 'megaphone-outline',
                  href: '/staff/notices',
                },
              ] as RoleMenuItem[]
            }
          />
        </>
      ) : null}
    </Screen>
  );
}

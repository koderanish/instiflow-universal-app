import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { AppText, Button, Card, Chip, Row, SegmentedControl } from '@staff/components/ui';
import { Screen } from '@staff/components/screen';
import { SCHOOL } from '@staff/config/school';
import { useMyAttendance, useMyDuties } from '@staff/features/staff/hooks';
import { ATTENDANT_BUILD, DRIVER_BUILD, SUPPORT_BUILD } from '@staff/lib/build';
import { isBusAttendant, isDriver, isSupportStaff, roleLabel } from '@staff/lib/roles';
import { PressableScale } from '@staff/motion/pressable-scale';
import { useAuthStore } from '@staff/stores/auth-store';
import { RegistrationStatusCard } from '@shared/notifications/registration-status-card';
import { fonts, useTheme } from '@staff/theme';
import { usePrefsStore } from '@teacher/stores/prefs-store';
import type { ThemeMode } from '@teacher/lib/prefs';

export default function ProfileScreen() {
  const { colors } = useTheme();
  const user = useAuthStore((s) => s.user);
  const logout = useAuthStore((s) => s.logout);
  const attendantOnly = isBusAttendant(user) && !isDriver(user) && !isSupportStaff(user);
  const supportOnly = isSupportStaff(user) && !isDriver(user) && !isBusAttendant(user);
  const attendance = useMyAttendance(undefined, !attendantOnly);
  // Support duties live on their own screen; the payroll duty wallet list
  // is not support work, so it is neither fetched nor shown for them.
  const duties = useMyDuties(!attendantOnly && !supportOnly);
  const pendingDuties = (duties.data ?? []).filter((d) => d.status === 'assigned').length;
  const themeMode = usePrefsStore((s) => s.themeMode);
  const setThemeMode = usePrefsStore((s) => s.setThemeMode);
  const [busy, setBusy] = useState(false);
  const name = attendance.data?.employee.name ?? user?.full_name ?? '';
  const schoolName = user?.institution?.name?.trim() || SCHOOL.name;

  const signOut = async () => {
    if (busy) return;
    setBusy(true);
    await logout();
  };

  return (
    <Screen
      refreshing={attendance.isRefetching || duties.isRefetching}
      onRefresh={() => {
        void attendance.refetch();
        void duties.refetch();
      }}
    >
      <View style={{ marginTop: 8 }}>
        <AppText variant="display" style={{ fontSize: 40, lineHeight: 44 }}>
          {name}
        </AppText>
        <Row style={{ marginTop: 12, gap: 10 }}>
          <Chip label={roleLabel(user)} />
          <AppText muted style={{ fontSize: 14, flex: 1 }} numberOfLines={1}>
            {schoolName}
          </AppText>
        </Row>
        {user?.email ? (
          <AppText muted style={{ marginTop: 8, fontSize: 14 }}>
            {user.email}
          </AppText>
        ) : null}
      </View>
{attendantOnly ? null : (
      <Card style={{ paddingVertical: 4, marginTop: 8 }}>
        <PressableScale
          accessibilityRole="button"
          accessibilityLabel="My duties"
          onPress={() => router.push(supportOnly ? '/staff/support-tasks' : '/staff/my-duties')}
          scaleTo={0.98}
          style={{ flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 16 }}
        >
          <View
            style={{
              width: 36,
              height: 36,
              borderRadius: 12,
              backgroundColor: colors.accentTint,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Ionicons name="clipboard" size={18} color={colors.accentInk} />
          </View>
          <AppText style={{ flex: 1, fontFamily: fonts.semibold, fontSize: 16 }}>My duties</AppText>
          {!supportOnly && pendingDuties > 0 ? <Chip label={`${pendingDuties} new`} tone="warn" /> : null}
          <Ionicons name="chevron-forward" size={18} color={colors.faint} />
        </PressableScale>
      </Card>
      )}
      <Card style={{ paddingVertical: 4, marginTop: 8 }}>
        <PressableScale
          accessibilityRole="button"
          accessibilityLabel="My pay"
          onPress={() => router.push('/staff/my-pay')}
          scaleTo={0.98}
          style={{ flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 16 }}
        >
          <View
            style={{
              width: 36,
              height: 36,
              borderRadius: 12,
              backgroundColor: colors.accentTint,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Ionicons name="wallet" size={18} color={colors.accentInk} />
          </View>
          <AppText style={{ flex: 1, fontFamily: fonts.semibold, fontSize: 16 }}>My pay</AppText>
          <Ionicons name="chevron-forward" size={18} color={colors.faint} />
        </PressableScale>
      </Card>
      {attendantOnly
        ? (
            [
              { label: 'Emergency contacts', icon: 'call', href: '/staff/emergency-contacts' },
              { label: 'Vehicle issue', icon: 'construct', href: '/staff/vehicle-issues' },
              { label: 'Safety report', icon: 'shield', href: '/staff/safety-report' },
            ] as const
          ).map((item) => (
            <Card key={item.label} style={{ paddingVertical: 4, marginTop: 8 }}>
              <PressableScale
                accessibilityRole="button"
                accessibilityLabel={item.label}
                onPress={() => router.push(item.href)}
                scaleTo={0.98}
                style={{ flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 16 }}
              >
                <View
                  style={{
                    width: 36,
                    height: 36,
                    borderRadius: 12,
                    backgroundColor: colors.accentTint,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Ionicons name={item.icon} size={18} color={colors.accentInk} />
                </View>
                <AppText style={{ flex: 1, fontFamily: fonts.semibold, fontSize: 16 }}>
                  {item.label}
                </AppText>
                <Ionicons name="chevron-forward" size={18} color={colors.faint} />
              </PressableScale>
            </Card>
          ))
        : null}
      <Card style={{ paddingVertical: 4, marginTop: 8 }}>
        <PressableScale
          accessibilityRole="button"
          accessibilityLabel="Scan Attendance QR"
          onPress={() => router.push('/staff/attendance')}
          scaleTo={0.98}
          style={{ flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 16 }}
        >
          <View
            style={{
              width: 36,
              height: 36,
              borderRadius: 12,
              backgroundColor: colors.accentTint,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Ionicons name="scan" size={18} color={colors.accentInk} />
          </View>
          <AppText style={{ flex: 1, fontFamily: fonts.semibold, fontSize: 16 }}>Scan Attendance QR</AppText>
          <Ionicons name="chevron-forward" size={18} color={colors.faint} />
        </PressableScale>
      </Card>
      <Card style={{ paddingVertical: 4, marginTop: 8 }}>
        <PressableScale
          accessibilityRole="button"
          accessibilityLabel="Change password"
          onPress={() => router.push('/staff/change-password')}
          scaleTo={0.98}
          style={{ flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 16 }}
        >
          <View
            style={{
              width: 36,
              height: 36,
              borderRadius: 12,
              backgroundColor: colors.accentTint,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Ionicons name="lock-closed" size={18} color={colors.accentInk} />
          </View>
          <AppText style={{ flex: 1, fontFamily: fonts.semibold, fontSize: 16 }}>
            Change password
          </AppText>
          <Ionicons name="chevron-forward" size={18} color={colors.faint} />
        </PressableScale>
      </Card>

      <Card style={{ paddingVertical: 4, marginTop: 8 }}>
        <PressableScale
          accessibilityRole="button"
          accessibilityLabel="My leave"
          onPress={() => router.push('/staff/my-leave')}
          scaleTo={0.98}
          style={{ flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 16 }}
        >
          <View
            style={{
              width: 36,
              height: 36,
              borderRadius: 12,
              backgroundColor: colors.accentTint,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Ionicons name="calendar" size={18} color={colors.accentInk} />
          </View>
          <AppText style={{ flex: 1, fontFamily: fonts.semibold, fontSize: 16 }}>My leave</AppText>
          <Ionicons name="chevron-forward" size={18} color={colors.faint} />
        </PressableScale>
      </Card>
      <Card style={{ paddingVertical: 4, marginTop: 8 }}>
        <PressableScale
          accessibilityRole="button"
          accessibilityLabel="Notices"
          onPress={() => router.push('/staff/notices')}
          scaleTo={0.98}
          style={{ flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 16 }}
        >
          <View
            style={{
              width: 36,
              height: 36,
              borderRadius: 12,
              backgroundColor: colors.accentTint,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Ionicons name="megaphone" size={18} color={colors.accentInk} />
          </View>
          <AppText style={{ flex: 1, fontFamily: fonts.semibold, fontSize: 16 }}>Notices</AppText>
          <Ionicons name="chevron-forward" size={18} color={colors.faint} />
        </PressableScale>
      </Card>
      <View style={{ marginTop: 8 }}>
        <RegistrationStatusCard />
      </View>
      <Card style={{ gap: 10, marginTop: 8 }}>
        <AppText variant="label">Appearance</AppText>
        <SegmentedControl<ThemeMode>
          options={[
            { value: 'system', label: 'System' },
            { value: 'light', label: 'Light' },
            { value: 'dark', label: 'Dark' },
          ]}
          value={themeMode}
          onChange={(next) => setThemeMode(next)}
        />
      </Card>
      <View style={{ marginTop: 6 }}>
        <Button label="Sign out" tone="danger" loading={busy} onPress={signOut} />
      </View>
      <AppText variant="caption" style={{ textAlign: 'center', color: colors.faint }}>
        {isDriver(user)
          ? `InstiFlow Driver · ${DRIVER_BUILD}`
          : attendantOnly
            ? `InstiFlow Bus Attendant · ${ATTENDANT_BUILD}`
            : supportOnly
              ? `InstiFlow Support Staff · ${SUPPORT_BUILD}`
              : 'InstiFlow Staff · v1.0.0'}
      </AppText>
    </Screen>
  );
}

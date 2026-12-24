import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { AppText, Button, Card, Chip, Row } from '@staff/components/ui';
import { Screen } from '@staff/components/screen';
import { SCHOOL } from '@staff/config/school';
import { useMyAttendance } from '@staff/features/staff/hooks';
import { roleLabel } from '@staff/lib/roles';
import { PressableScale } from '@staff/motion/pressable-scale';
import { useAuthStore } from '@staff/stores/auth-store';
import { fonts, useTheme } from '@staff/theme';

export default function ProfileScreen() {
  const { colors } = useTheme();
  const user = useAuthStore((s) => s.user);
  const logout = useAuthStore((s) => s.logout);
  const attendance = useMyAttendance();
  const [busy, setBusy] = useState(false);
  const name = attendance.data?.employee.name ?? user?.full_name ?? '';

  const signOut = async () => {
    setBusy(true);
    await logout();
  };

  return (
    <Screen>
      <View style={{ marginTop: 8 }}>
        <AppText variant="display" style={{ fontSize: 40, lineHeight: 44 }}>
          {name}
        </AppText>
        <Row style={{ marginTop: 12, gap: 10 }}>
          <Chip label={roleLabel(user)} />
          <AppText muted style={{ fontSize: 14 }}>
            {SCHOOL.name}
          </AppText>
        </Row>
        {user?.email ? (
          <AppText muted style={{ marginTop: 8, fontSize: 14 }}>
            {user.email}
          </AppText>
        ) : null}
      </View>
      <Card style={{ paddingVertical: 4, marginTop: 8 }}>
        <PressableScale accessibilityRole="button" accessibilityLabel="My pay" onPress={() => router.push('/staff/my-pay')} scaleTo={0.98} style={{ flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 16 }}>
          <View style={{ width: 36, height: 36, borderRadius: 12, backgroundColor: colors.accentTint, alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name="wallet" size={18} color={colors.accentInk} />
          </View>
          <AppText style={{ flex: 1, fontFamily: fonts.semibold, fontSize: 16 }}>My pay</AppText>
          <Ionicons name="chevron-forward" size={18} color={colors.faint} />
        </PressableScale>
      </Card>
      <Card style={{ paddingVertical: 4, marginTop: 8 }}>
        <PressableScale accessibilityRole="button" accessibilityLabel="Change password" onPress={() => router.push('/staff/change-password')} scaleTo={0.98} style={{ flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 16 }}>
          <View style={{ width: 36, height: 36, borderRadius: 12, backgroundColor: colors.accentTint, alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name="lock-closed" size={18} color={colors.accentInk} />
          </View>
          <AppText style={{ flex: 1, fontFamily: fonts.semibold, fontSize: 16 }}>Change password</AppText>
          <Ionicons name="chevron-forward" size={18} color={colors.faint} />
        </PressableScale>
      </Card>
      <View style={{ marginTop: 6 }}>
        <Button label="Sign out" tone="danger" loading={busy} onPress={signOut} />
      </View>
      <AppText variant="caption" style={{ textAlign: 'center', color: colors.faint }}>
        InstiFlow Staff · v1.0.0
      </AppText>
    </Screen>
  );
}

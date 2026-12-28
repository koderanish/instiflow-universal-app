import { StyleSheet, View } from 'react-native';
import type { Href } from 'expo-router';

import { ModuleHub } from '@admin/components/module-hub';
import { usePreviewStore } from '@admin/preview-store';
import { getAvailableRoles } from '@shared/auth/roles';
import { useAuthStore } from '@shared/stores/auth-store';
import { Button } from '@teacher/components/ui/button';
import { Card } from '@teacher/components/ui/card';
import { Text } from '@teacher/components/ui/text';
import { spacing } from '@teacher/theme';
import { ADMIN_BUILD, ADMIN_PATHS } from '@admin/navigation';

export default function AdminMoreTab() {
  const user = useAuthStore((state) => state.user);
  const logout = useAuthStore((state) => state.logout);
  const activeRole = useAuthStore((state) => state.activeRole);
  const exitPreview = usePreviewStore((state) => state.exitPreview);
  const isAdmin = getAvailableRoles(user).includes('admin');

  return (
    <ModuleHub
      title="More"
      subtitle={
        isAdmin
          ? 'School, academics, people, finance, transport, chat, reports.'
          : 'Modules your access allows.'
      }
      links={[
        ...(isAdmin
          ? [
              {
                label: 'Role preview',
                subtitle: 'See Teacher, Driver, Attendant, Support or custom menu',
                icon: 'eye-outline' as const,
                href: ADMIN_PATHS.preview as Href,
              },
            ]
          : []),
        {
          label: 'My QR',
          subtitle: 'Your staff QR for gate attendance',
          icon: 'qr-code-outline',
          href: ADMIN_PATHS.myQr as Href,
        },
        {
          label: 'Scan staff QR',
          subtitle: 'Mark staff attendance by scanning',
          icon: 'scan-outline',
          href: ADMIN_PATHS.scanStaff as Href,
          permissions: ['staff_attendance.scan'],
        },
        {
          label: 'Change password',
          subtitle: 'Update your sign-in password',
          icon: 'lock-closed-outline',
          href: ADMIN_PATHS.changePassword as Href,
        },
      ]}
      footer={
        <Card style={styles.profile}>
          <Text variant="label" numberOfLines={2}>
            {user?.full_name ?? 'Admin'}
          </Text>
          <Text variant="caption" numberOfLines={2}>
            {user?.email ?? ''}
            {activeRole ? ` · ${activeRole}` : ''}
          </Text>
          <Text variant="caption" numberOfLines={1}>
            Build {ADMIN_BUILD}
          </Text>
          <View style={styles.logout}>
            <Button
              label="Sign out"
              variant="secondary"
              fullWidth
              onPress={() => {
                exitPreview();
                void logout();
              }}
            />
          </View>
        </Card>
      }
    />
  );
}

const styles = StyleSheet.create({
  profile: { gap: 2, marginTop: spacing.lg, marginBottom: spacing.xxl },
  logout: { marginTop: spacing.md },
});

import { StyleSheet, View } from 'react-native';
import type { Href } from 'expo-router';

import { ModuleHub } from '@admin/components/module-hub';
import { useAuthStore } from '@shared/stores/auth-store';
import { Button } from '@teacher/components/ui/button';
import { Card } from '@teacher/components/ui/card';
import { Text } from '@teacher/components/ui/text';
import { spacing } from '@teacher/theme';

export default function AdminMoreTab() {
  const user = useAuthStore((state) => state.user);
  const logout = useAuthStore((state) => state.logout);
  const availableRoles = useAuthStore((state) => state.activeRole);

  return (
    <ModuleHub
      title="More"
      subtitle="Every module of the school."
      links={[
        {
          label: 'New admission',
          subtitle: 'Parent mobile, child, class, fees, admit',
          icon: 'person-add-outline',
          href: '/admin/(app)/admission' as Href,
        },
        {
          label: 'Send update',
          subtitle: 'Notice to parents or staff',
          icon: 'megaphone-outline',
          href: '/admin/(app)/send-update' as Href,
        },
        {
          label: 'Change password',
          subtitle: 'Update your sign-in password',
          icon: 'lock-closed-outline',
          href: '/admin/(app)/change-password' as Href,
        },
      ]}
      footer={
        <Card style={styles.profile}>
          <Text variant="label">{user?.full_name ?? 'Admin'}</Text>
          <Text variant="caption">
            {user?.email ?? ''}
            {availableRoles ? ` · ${availableRoles}` : ''}
          </Text>
          <View style={styles.logout}>
            <Button label="Sign out" variant="secondary" fullWidth onPress={() => void logout()} />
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

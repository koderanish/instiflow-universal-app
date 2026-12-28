import { useState } from 'react';
import { useRouter, type Href } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { adminErrorMessage } from '@admin/api';
import { useAuthStore } from '@shared/stores/auth-store';
import { authApi } from '@teacher/api/services';
import { AppHeader } from '@teacher/components/ui/app-header';
import { Button } from '@teacher/components/ui/button';
import { Card } from '@teacher/components/ui/card';
import { Input } from '@teacher/components/ui/input';
import { Screen } from '@teacher/components/ui/screen';
import { Text } from '@teacher/components/ui/text';
import { spacing } from '@teacher/theme';
import { ADMIN_PATHS } from '@admin/navigation';

export default function AdminChangePasswordScreen() {
  const router = useRouter();
  const user = useAuthStore((state) => state.user);
  const refreshProfile = useAuthStore((state) => state.refreshProfile);
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  const canSubmit = current.length > 0 && next.length >= 8 && confirm === next && !busy;

  const submit = async () => {
    if (!canSubmit) return;
    setBusy(true);
    setError(null);
    try {
      await authApi.changePassword(current, next);
      await refreshProfile();
      setDone(true);
    } catch (caught) {
      setError(adminErrorMessage(caught));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen>
      <AppHeader
        title="Change password"
        subtitle={user?.must_change_password ? 'Set a new password to continue.' : undefined}
        onBack={user?.must_change_password ? undefined : () => router.back()}
      />
      <Card style={styles.card}>
        {done ? (
          <>
            <Text variant="label">Password changed.</Text>
            <Button
              label="Go to Today"
              fullWidth
              onPress={() => router.replace(ADMIN_PATHS.today as Href)}
            />
          </>
        ) : (
          <>
            <Input
              label="Current password"
              value={current}
              onChangeText={setCurrent}
              secureTextEntry
              autoComplete="current-password"
            />
            <Input
              label="New password"
              value={next}
              onChangeText={setNext}
              secureTextEntry
              autoComplete="new-password"
              error={next.length > 0 && next.length < 8 ? 'Use at least 8 characters.' : null}
            />
            <Input
              label="Confirm new password"
              value={confirm}
              onChangeText={setConfirm}
              secureTextEntry
              autoComplete="new-password"
              error={confirm.length > 0 && confirm !== next ? 'Passwords do not match.' : null}
            />
            {error ? (
              <Text variant="caption" color="danger">
                {error}
              </Text>
            ) : null}
            <View>
              <Button label="Change password" fullWidth loading={busy} disabled={!canSubmit} onPress={() => void submit()} />
            </View>
          </>
        )}
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: { gap: spacing.md, marginTop: spacing.lg },
});

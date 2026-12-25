import { router } from 'expo-router';
import { useState } from 'react';

import { useAuthStore } from '@shared/stores/auth-store';
import { authApi } from '@staff/api/services';
import { AppText, Button, ErrorBanner, TextField } from '@staff/components/ui';
import { Screen } from '@staff/components/screen';
import { friendlyError } from '@staff/lib/errors';
import { queryClient } from '@staff/lib/query-client';

const MIN_LENGTH = 8;

export default function ChangePasswordScreen() {
  const user = useAuthStore((s) => s.user);
  const refreshProfile = useAuthStore((s) => s.refreshProfile);
  const logout = useAuthStore((s) => s.logout);
  const forced = Boolean(user?.must_change_password);

  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  const mismatch = confirm.length > 0 && confirm !== next;
  const tooShort = next.length > 0 && next.length < MIN_LENGTH;
  const canSubmit = current.length > 0 && next.length >= MIN_LENGTH && confirm === next && !busy;

  const submit = async () => {
    if (!canSubmit) return;
    setBusy(true);
    setError(null);
    try {
      await authApi.changePassword({ currentPassword: current, newPassword: next });
      await refreshProfile();
      await queryClient.invalidateQueries();
      setDone(true);
    } catch (e) {
      setError(friendlyError(e, 'Could not change the password. Please try again.'));
    } finally {
      setBusy(false);
    }
  };

  if (done) {
    return (
      <Screen>
        <AppText variant="display">Password changed</AppText>
        <AppText muted>Use your new password the next time you sign in.</AppText>
        <Button label="Continue" onPress={() => router.replace('/staff/(app)')} />
      </Screen>
    );
  }

  return (
    <Screen gap={16}>
      <AppText variant="display">Change password</AppText>
      {forced ? <AppText muted>Set a new password to finish activating your account.</AppText> : null}
      {error ? <ErrorBanner message={error} /> : null}
      <TextField label="Current password" value={current} onChangeText={setCurrent} secureTextEntry autoComplete="current-password" />
      <TextField label="New password" value={next} onChangeText={setNext} secureTextEntry autoComplete="new-password" error={tooShort ? `Use at least ${MIN_LENGTH} characters` : undefined} />
      <TextField label="Confirm new password" value={confirm} onChangeText={setConfirm} secureTextEntry autoComplete="new-password" error={mismatch ? 'Passwords do not match' : undefined} />
      <Button label="Save password" onPress={submit} loading={busy} disabled={!canSubmit} />
      {forced ? (
        <Button label="Sign out" tone="outline" onPress={() => void logout()} disabled={busy} />
      ) : (
        <Button label="Cancel" tone="outline" onPress={() => router.replace('/staff/profile')} />
      )}
    </Screen>
  );
}

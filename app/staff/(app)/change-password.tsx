import { router } from 'expo-router';
import { useState } from 'react';

import { authApi } from '@staff/api/services';
import { AppText, Button, ErrorBanner, TextField } from '@staff/components/ui';
import { Screen } from '@staff/components/screen';
import { friendlyError } from '@staff/lib/errors';

const MIN_LENGTH = 8;

export default function ChangePasswordScreen() {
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
        <Button label="Back to profile" onPress={() => router.replace('/staff/profile')} />
      </Screen>
    );
  }

  return (
    <Screen gap={16}>
      <AppText variant="display">Change password</AppText>
      {error ? <ErrorBanner message={error} /> : null}
      <TextField label="Current password" value={current} onChangeText={setCurrent} secureTextEntry autoComplete="current-password" />
      <TextField label="New password" value={next} onChangeText={setNext} secureTextEntry autoComplete="new-password" error={tooShort ? `Use at least ${MIN_LENGTH} characters` : undefined} />
      <TextField label="Confirm new password" value={confirm} onChangeText={setConfirm} secureTextEntry autoComplete="new-password" error={mismatch ? 'Passwords do not match' : undefined} />
      <Button label="Save password" onPress={submit} loading={busy} disabled={!canSubmit} />
      <Button label="Cancel" tone="outline" onPress={() => router.replace('/staff/profile')} />
    </Screen>
  );
}

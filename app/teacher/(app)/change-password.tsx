import { useRouter } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, StyleSheet, View } from 'react-native';

import { useSubmitLock } from '@shared/hooks/use-submit-lock';
import { ApiError } from '@teacher/api/client';
import { authApi } from '@teacher/api/services';
import { CollapsingScreen } from '@teacher/components/collapsing-screen';
import { BackButton } from '@teacher/components/ui/app-header';
import { Button } from '@teacher/components/ui/button';
import { Card } from '@teacher/components/ui/card';
import { Input } from '@teacher/components/ui/input';
import { SuccessOverlay } from '@teacher/components/ui/success-overlay';
import { Text } from '@teacher/components/ui/text';
import { useT } from '@teacher/i18n';
import { queryClient } from '@teacher/lib/query-client';
import { useAuthStore } from '@teacher/stores/auth-store';
import { fonts, spacing, useStyles, type Theme } from '@teacher/theme';
import { toUserFacingError } from '@teacher/utils/errors';

const MIN_LENGTH = 8;

/**
 * Teacher Change Password screen.
 * Reached automatically from PASSWORD_CHANGE_REQUIRED 403 gates or manually from Profile.
 */
export default function TeacherChangePasswordScreen() {
  const router = useRouter();
  const t = useT();
  const styles = useStyles(createStyles);
  const submitLock = useSubmitLock();
  const user = useAuthStore((s) => s.user);
  const refreshProfile = useAuthStore((s) => s.refreshProfile);
  const logout = useAuthStore((s) => s.logout);
  const forced = Boolean(user?.must_change_password);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  const tooShort = newPassword.length > 0 && newPassword.length < MIN_LENGTH;
  const mismatch = confirmPassword.length > 0 && confirmPassword !== newPassword;
  const canSubmit =
    currentPassword.length > 0 &&
    newPassword.length >= MIN_LENGTH &&
    confirmPassword === newPassword &&
    !busy;

  const submit = async () => {
    if (!canSubmit || !submitLock.acquire()) return;
    setBusy(true);
    setError(null);
    try {
      await authApi.changePassword(currentPassword, newPassword);
      await refreshProfile();
      await queryClient.invalidateQueries();
      setDone(true);
    } catch (e) {
      setError(e instanceof ApiError && e.status === 400 && e.message ? e.message : toUserFacingError(e, t).message);
    } finally {
      setBusy(false);
      submitLock.release();
    }
  };

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.flex}>
      <CollapsingScreen
        title={t('errors.passwordChangeCta')}
        subtitle={forced ? t('errors.passwordChangeBody') : undefined}
        leading={
          forced ? undefined : (
            <BackButton onBack={() => (router.canGoBack() ? router.back() : router.replace('/teacher/(app)/(tabs)'))} />
          )
        }
      >
        <Card>
          <View style={styles.form}>
            <Input
              label="Current password"
              value={currentPassword}
              onChangeText={(v) => {
                setCurrentPassword(v);
                setError(null);
              }}
              secureTextEntry
              autoComplete="current-password"
            />
            <Input
              label="New password"
              value={newPassword}
              onChangeText={(v) => {
                setNewPassword(v);
                setError(null);
              }}
              secureTextEntry
              autoComplete="new-password"
              error={tooShort ? `Use at least ${MIN_LENGTH} characters` : null}
            />
            <Input
              label="Confirm new password"
              value={confirmPassword}
              onChangeText={(v) => {
                setConfirmPassword(v);
                setError(null);
              }}
              secureTextEntry
              autoComplete="new-password"
              error={mismatch ? 'Passwords do not match' : null}
            />
            {error ? (
              <Text variant="caption" style={styles.error}>
                {error}
              </Text>
            ) : null}
            <Button
              label={t('errors.passwordChangeCta')}
              onPress={() => void submit()}
              loading={busy}
              disabled={!canSubmit}
              fullWidth
            />
            {forced ? (
              <Button
                label="Sign out"
                variant="secondary"
                onPress={() => void logout()}
                disabled={busy}
                fullWidth
              />
            ) : null}
          </View>
        </Card>
      </CollapsingScreen>

      <SuccessOverlay
        visible={done}
        title="Password updated"
        message="You can now continue to your classes."
        onDone={() => router.replace('/teacher/(app)/(tabs)')}
      />
    </KeyboardAvoidingView>
  );
}

const createStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    flex: { flex: 1, backgroundColor: colors.bg },
    form: { gap: spacing.md },
    error: { ...fonts.semibold, color: colors.badFg },
  });

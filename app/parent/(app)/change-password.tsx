import { useMutation } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useRef, useState, type ComponentRef } from 'react';
import { Keyboard, StyleSheet, type TextInput, View } from 'react-native';

import { useAuthStore } from '@shared/stores/auth-store';
import { authApi } from '@parent/api/services';
import { queryClient } from '@parent/providers/query-provider';
import { Hint } from '@parent/components/account/bits';
import { DrawnCheck } from '@parent/components/account/drawn-check';
import { ErrorBanner } from '@parent/components/account/error-banner';
import { useErrorText } from '@parent/components/account/error-text';
import { FormScreen } from '@parent/components/account/form-screen';
import { Glide } from '@parent/components/account/motion-bits';
import { useGoBack } from '@parent/components/account/nav';
import { PasswordField } from '@parent/components/account/password-field';
import { RuleLine, StrengthMeter } from '@parent/components/account/password-rules';
import { WashCard } from '@parent/components/account/surfaces';
import { AppText, BackHeader, PrimaryButton } from '@parent/components/ui';
import { useT } from '@parent/i18n';
import { validationMessage } from '@parent/lib/errors';
import { checkChangePassword } from '@parent/lib/password';
import { passwordStrength } from '@parent/lib/password-strength';
import { successHaptic } from '@parent/motion/haptics';
import { Reveal } from '@parent/motion/reveal';
import { fonts, useTheme } from '@parent/theme';

export default function ChangePasswordScreen() {
  const t = useT();
  const { colors } = useTheme();
  const errorText = useErrorText();
  const goBack = useGoBack();
  const user = useAuthStore((s) => s.user);
  const refreshProfile = useAuthStore((s) => s.refreshProfile);
  const logout = useAuthStore((s) => s.logout);
  const forced = Boolean(user?.must_change_password);
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const nextRef = useRef<ComponentRef<typeof TextInput>>(null);
  const confirmRef = useRef<ComponentRef<typeof TextInput>>(null);

  const change = useMutation({ mutationFn: authApi.changePassword });
  const check = checkChangePassword({ current, next, confirm }, t);
  const strength = passwordStrength(next, t);
  const touched = next.length > 0 || confirm.length > 0;

  const submit = () => {
    if (!check.ok || change.isPending) return;
    Keyboard.dismiss();
    setError(null);
    const wasForced = forced;
    change.mutate(
      { currentPassword: current, newPassword: next },
      {
        onSuccess: async () => {
          successHaptic();
          setCurrent('');
          setNext('');
          setConfirm('');
          await refreshProfile();
          await queryClient.invalidateQueries();
          setDone(true);
          if (wasForced) {
            router.replace('/parent/(app)/(tabs)');
          }
        },
        onError: (e) => setError(validationMessage(e) ?? errorText(e)),
      },
    );
  };

  const edit = (setter: (v: string) => void) => (v: string) => {
    setter(v);
    setError(null);
    setDone(false);
  };

  return (
    <FormScreen header={<BackHeader title={t('account.password.title')} subtitle={t('account.password.subtitle')} onBack={forced ? () => void logout() : goBack} />}>
      {done ? (
        <Reveal index={0}>
          <WashCard tint={colors.goodBg}>
            <View style={styles.success}>
              <DrawnCheck />
              <View style={{ flex: 1 }}>
                <AppText style={{ fontFamily: fonts.semibold, fontSize: 20 }}>{t('account.password.doneTitle')}</AppText>
                <AppText variant="caption" style={{ fontSize: 15, lineHeight: 22, marginTop: 6 }}>
                  {t('account.password.doneMessage')}
                </AppText>
              </View>
            </View>
          </WashCard>
        </Reveal>
      ) : null}

      <Reveal index={0} style={{ gap: 18 }}>
        <PasswordField label={t('account.password.current')} value={current} onChangeText={edit(setCurrent)} autoComplete="current-password" returnKeyType="next" onSubmitEditing={() => nextRef.current?.focus()} />
        <PasswordField inputRef={nextRef} label={t('account.password.new')} value={next} onChangeText={edit(setNext)} autoComplete="new-password" returnKeyType="next" onSubmitEditing={() => confirmRef.current?.focus()} />
        {next.length > 0 ? <StrengthMeter strength={strength} /> : null}
        <View style={styles.rules}>
          {check.rules.map((r) => (
            <RuleLine key={r.id} label={r.label} met={r.met} />
          ))}
          <RuleLine label={t('account.password.rule.different')} met={check.differs} />
        </View>
        <PasswordField inputRef={confirmRef} label={t('account.password.confirm')} value={confirm} onChangeText={edit(setConfirm)} autoComplete="new-password" returnKeyType="done" onSubmitEditing={submit} />
        {confirm.length > 0 ? <RuleLine label={check.matches ? t('account.password.matchYes') : t('account.password.matchNo')} met={check.matches} /> : null}
      </Reveal>

      {error ? <ErrorBanner message={error} /> : null}
      <Glide>
        <PrimaryButton label={t('account.password.submit')} onPress={submit} loading={change.isPending} disabled={!check.ok} />
      </Glide>
      {touched && check.blocker ? <Hint>{check.blocker}</Hint> : null}
      <Hint>{t('account.password.forgot')}</Hint>
    </FormScreen>
  );
}

const styles = StyleSheet.create({
  rules: { gap: 6, paddingHorizontal: 4 },
  success: { flexDirection: 'row', alignItems: 'center', gap: 16 },
});

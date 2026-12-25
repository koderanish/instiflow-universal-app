import { Ionicons } from '@expo/vector-icons';
import { zodResolver } from '@hookform/resolvers/zod';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useMemo, useRef, type ComponentRef } from 'react';
import { useForm } from 'react-hook-form';
import {
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  View,
  type TextInput,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { z } from 'zod';

import { LoginHero } from '@teacher/components/auth/login-hero';
import { Button } from '@teacher/components/ui/button';
import { FormInput } from '@teacher/components/ui/input';
import { Text } from '@teacher/components/ui/text';
import { useLogin } from '@teacher/features/auth/hooks';
import { useT, type TFunction } from '@teacher/i18n';
import { Reveal } from '@teacher/motion/reveal';
import { radius, spacing, useStyles, useTheme, type Theme } from '@teacher/theme';

const makeLoginSchema = (t: TFunction) =>
  z.object({
    email: z.email(t('auth.validEmail')),
    password: z.string().min(1, t('auth.passwordRequired')),
    schoolCode: z.string().optional(),
  });

type LoginFormValues = z.infer<ReturnType<typeof makeLoginSchema>>;

export default function LoginScreen() {
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const t = useT();
  const { login, isSubmitting, loginError, requiresSchoolCode, clearLoginError } = useLogin();
  const schema = useMemo(() => makeLoginSchema(t), [t]);
  const {
    control,
    handleSubmit,
    formState: { isValid },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(schema),
    defaultValues: { email: '', password: '', schoolCode: '' },
    mode: 'onChange',
  });
  const passwordRef = useRef<ComponentRef<typeof TextInput>>(null);

  useEffect(() => () => clearLoginError(), [clearLoginError]);

  const onSubmit = (values: LoginFormValues) => {
    Keyboard.dismiss();
    // Tier-1 guard: the button disables a frame later — never fire twice.
    if (isSubmitting) return;
    void login({
      email: values.email.trim(),
      password: values.password,
      ...(values.schoolCode ? { schoolCode: values.schoolCode.trim() } : {}),
    }).catch(() => undefined);
  };

  const submit = () => void handleSubmit(onSubmit)();

  return (
    <View style={styles.screen}>
      <StatusBar style="light" />
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.flex}
      >
        <ScrollView
          contentContainerStyle={[styles.content, { paddingBottom: Math.max(insets.bottom, 24) }]}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          showsVerticalScrollIndicator={false}
          bounces={false}
        >
          <LoginHero topInset={insets.top} />

          <Reveal index={1} style={styles.sheetWrap}>
            <View style={styles.sheet}>
              <Text variant="title" style={styles.welcome}>
                {t('auth.welcome')}
              </Text>
              <Text variant="caption" style={styles.caption}>
                {t('auth.caption')}
              </Text>

              <View style={styles.form}>
                <FormInput
                  control={control}
                  name="email"
                  label={t('auth.email')}
                  placeholder={t('auth.emailPlaceholder')}
                  icon="mail-outline"
                  keyboardType="email-address"
                  autoComplete="email"
                  returnKeyType="next"
                  onSubmitEditing={() => passwordRef.current?.focus()}
                />
                <FormInput
                  control={control}
                  name="password"
                  label={t('auth.password')}
                  placeholder={t('auth.passwordPlaceholder')}
                  icon="lock-closed-outline"
                  secureTextEntry
                  autoComplete="password"
                  returnKeyType="go"
                  inputRef={passwordRef}
                  onSubmitEditing={submit}
                />
                {requiresSchoolCode ? (
                  <FormInput
                    control={control}
                    name="schoolCode"
                    label={t('auth.schoolCode')}
                    placeholder={t('auth.schoolCodePlaceholder')}
                    icon="business-outline"
                    autoCapitalize="characters"
                  />
                ) : null}

                {loginError ? (
                  <View accessibilityRole="alert" style={styles.errorPill}>
                    <Ionicons name="alert-circle" size={16} color={colors.badFg} />
                    <Text variant="caption" style={styles.errorText}>
                      {loginError}
                    </Text>
                  </View>
                ) : null}

                <Button
                  label={t('auth.submit')}
                  onPress={submit}
                  loading={isSubmitting}
                  disabled={!isValid}
                  fullWidth
                />
              </View>

              <Text variant="caption" style={styles.hint}>
                {t('auth.hint')}
              </Text>
            </View>
          </Reveal>

          <View style={styles.footer}>
            <View style={styles.footerRow}>
              <Ionicons name="shield-checkmark-outline" size={13} color={colors.faint} />
              <Text variant="caption" style={styles.footerText}>
                {t('auth.secure')}
              </Text>
            </View>
            <View style={styles.footerRow}>
              <View style={styles.footerMark} />
              <Text variant="caption" style={styles.footerText}>
                {t('auth.poweredBy')}
              </Text>
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const createStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    screen: { flex: 1, backgroundColor: colors.bg },
    flex: { flex: 1 },
    content: { flexGrow: 1 },
    // The form sheet overlaps the gradient so the two read as one surface.
    sheetWrap: { marginTop: -32 },
    sheet: {
      backgroundColor: colors.bg,
      borderTopLeftRadius: 32,
      borderTopRightRadius: 32,
      paddingHorizontal: spacing.xxl,
      paddingTop: 28,
      paddingBottom: spacing.sm,
    },
    welcome: { fontSize: 26, lineHeight: 30 },
    caption: { marginTop: spacing.xs },
    form: { gap: 18, marginTop: spacing.xl },
    errorPill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      backgroundColor: colors.badBg,
      borderRadius: radius.lg,
      paddingHorizontal: spacing.md + 2,
      paddingVertical: spacing.md,
    },
    errorText: { flex: 1, color: colors.badFg },
    hint: { marginTop: spacing.xl, textAlign: 'center', fontSize: 13 },
    footer: { marginTop: 'auto', paddingTop: 28, paddingBottom: 28, gap: 10, alignItems: 'center' },
    footerRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    footerText: { fontSize: 12 },
    footerMark: { width: 14, height: 14, borderRadius: 4, backgroundColor: colors.accent },
  });

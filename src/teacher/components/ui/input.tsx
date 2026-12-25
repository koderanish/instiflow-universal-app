import { useState, type ComponentProps, type ComponentRef, type Ref } from 'react';
import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, TextInput, View } from 'react-native';
import { Controller } from 'react-hook-form';
import type { Control, FieldPath, FieldValues } from 'react-hook-form';

import { useT } from '@teacher/i18n';
import { PressableScale } from '@teacher/motion/pressable-scale';
import { fonts, radius, spacing, typography, useStyles, useTheme, type Theme } from '@teacher/theme';
import { Text } from './text';

type AutoComplete = ComponentProps<typeof TextInput>['autoComplete'];
type IoniconName = ComponentProps<typeof Ionicons>['name'];

export interface InputProps {
  label: string;
  value: string;
  onChangeText: (text: string) => void;
  placeholder?: string;
  secureTextEntry?: boolean;
  keyboardType?: 'default' | 'email-address' | 'numeric' | 'phone-pad';
  autoCapitalize?: 'none' | 'sentences' | 'words' | 'characters';
  autoComplete?: AutoComplete;
  error?: string | null;
  disabled?: boolean;
  /** Icon drawn inside the field on the left. */
  icon?: IoniconName;
  returnKeyType?: ComponentProps<typeof TextInput>['returnKeyType'];
  onSubmitEditing?: () => void;
  inputRef?: Ref<ComponentRef<typeof TextInput>>;
}

/** Controlled text input with label, optional show/hide for passwords and inline error. */
export function Input({
  label,
  value,
  onChangeText,
  placeholder,
  secureTextEntry,
  keyboardType = 'default',
  autoCapitalize = 'none',
  autoComplete,
  error,
  disabled,
  icon,
  returnKeyType,
  onSubmitEditing,
  inputRef,
}: InputProps) {
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const t = useT();
  const [isSecureVisible, setIsSecureVisible] = useState(false);
  const [focused, setFocused] = useState(false);
  const isSecure = secureTextEntry === true;
  const hasError = Boolean(error);

  return (
    <View style={styles.container}>
      <Text variant="label">{label}</Text>
      <View
        style={[
          styles.inputRow,
          focused && styles.inputFocused,
          hasError && styles.inputError,
          disabled && styles.inputDisabled,
        ]}
      >
        {icon ? <Ionicons name={icon} size={18} color={colors.faint} /> : null}
        <TextInput
          ref={inputRef}
          style={styles.input}
          value={value}
          onChangeText={onChangeText}
          placeholder={placeholder}
          placeholderTextColor={colors.faint}
          selectionColor={colors.accent}
          secureTextEntry={isSecure && !isSecureVisible}
          keyboardType={keyboardType}
          autoCapitalize={autoCapitalize}
          autoCorrect={false}
          autoComplete={autoComplete}
          returnKeyType={returnKeyType}
          onSubmitEditing={onSubmitEditing}
          editable={!disabled}
          accessibilityLabel={label}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
        />
        {isSecure ? (
          <PressableScale
            onPress={() => setIsSecureVisible((visible) => !visible)}
            accessibilityRole="button"
            accessibilityLabel={isSecureVisible ? t('common.hidePassword') : t('common.showPassword')}
            hitSlop={8}
            style={styles.toggle}
          >
            <Ionicons name={isSecureVisible ? 'eye-off-outline' : 'eye-outline'} size={20} color={colors.muted} />
          </PressableScale>
        ) : null}
      </View>
      {hasError ? <Text variant="caption" style={styles.error}>{error}</Text> : null}
    </View>
  );
}

interface FormInputProps<TFieldValues extends FieldValues> {
  control: Control<TFieldValues>;
  name: FieldPath<TFieldValues>;
  label: string;
  placeholder?: string;
  secureTextEntry?: boolean;
  keyboardType?: InputProps['keyboardType'];
  autoCapitalize?: InputProps['autoCapitalize'];
  autoComplete?: AutoComplete;
  disabled?: boolean;
  icon?: InputProps['icon'];
  returnKeyType?: InputProps['returnKeyType'];
  onSubmitEditing?: InputProps['onSubmitEditing'];
  inputRef?: InputProps['inputRef'];
}

/** Input bound to a react-hook-form field, showing the field validation error. */
export function FormInput<TFieldValues extends FieldValues>({
  control,
  name,
  label,
  ...inputProps
}: FormInputProps<TFieldValues>) {
  return (
    <Controller
      control={control}
      name={name}
      render={({ field: { onChange, value }, fieldState: { error } }) => (
        <Input
          label={label}
          value={value ?? ''}
          onChangeText={onChange}
          error={error?.message ?? null}
          {...inputProps}
        />
      )}
    />
  );
}

const createStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    container: {
      gap: spacing.sm,
    },
    inputRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md,
      minHeight: 56,
      backgroundColor: colors.card,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: radius.lg,
      paddingHorizontal: spacing.lg,
    },
    inputFocused: {
      borderColor: colors.accent,
    },
    inputError: {
      borderColor: colors.badFg,
    },
    inputDisabled: {
      opacity: 0.6,
    },
    input: {
      flex: 1,
      minHeight: 56,
      ...fonts.body,
      fontSize: typography.fontSizes.lg - 1,
      color: colors.ink,
      outlineWidth: 0,
    },
    toggle: {
      width: 36,
      height: 44,
      alignItems: 'center',
      justifyContent: 'center',
    },
    error: {
      color: colors.badFg,
    },
  });

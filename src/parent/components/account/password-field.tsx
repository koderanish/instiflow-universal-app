import { useState, type ComponentRef, type ReactNode, type Ref } from 'react';
import { StyleSheet, type TextInput, type TextInputProps } from 'react-native';

import { IconSwap } from '@parent/components/account/icon-swap';
import { TextField } from '@parent/components/account/text-field';
import { useT } from '@parent/i18n';
import { PressableScale } from '@parent/motion/pressable-scale';
import { useTheme } from '@parent/theme';

/** Password input with a show/hide button (52 by 56) whose icon cross-fades. */
export function PasswordField({
  label,
  value,
  onChangeText,
  autoComplete,
  returnKeyType,
  onSubmitEditing,
  inputRef,
  error,
  left,
}: {
  left?: ReactNode;
  label: string;
  value: string;
  onChangeText: (text: string) => void;
  autoComplete?: TextInputProps['autoComplete'];
  returnKeyType?: TextInputProps['returnKeyType'];
  onSubmitEditing?: () => void;
  inputRef?: Ref<ComponentRef<typeof TextInput>>;
  error?: boolean;
}) {
  const { colors } = useTheme();
  const t = useT();
  const [shown, setShown] = useState(false);
  return (
    <TextField
      label={label}
      error={error}
      left={left}
      inputRef={inputRef}
      autoCapitalize="none"
      autoCorrect={false}
      autoComplete={autoComplete}
      returnKeyType={returnKeyType}
      onSubmitEditing={onSubmitEditing}
      secureTextEntry={!shown}
      value={value}
      onChangeText={onChangeText}
      right={
        <PressableScale
          accessibilityRole="button"
          accessibilityLabel={t(shown ? 'account.password.hide' : 'account.password.show', { field: label.toLowerCase() })}
          onPress={() => setShown((s) => !s)}
          style={styles.eye}
        >
          <IconSwap active={shown} from="eye" to="eye-off" size={20} fromColor={colors.muted} toColor={colors.muted} />
        </PressableScale>
      }
    />
  );
}

const styles = StyleSheet.create({
  eye: { width: 52, height: 56, alignItems: 'center', justifyContent: 'center' },
});

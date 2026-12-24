import { useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';

import { Text } from '@teacher/components/ui/text';
import { fonts, radius, spacing, typography, useStyles, useTheme, type Theme } from '@teacher/theme';

export interface TextAreaProps {
  label: string;
  value: string;
  onChangeText: (text: string) => void;
  placeholder?: string;
  maxLength?: number;
  /** Small text shown under the field on the right, e.g. a character counter. */
  hint?: string;
  hintTone?: 'normal' | 'danger';
  editable?: boolean;
}

/** Multi-line themed text field with a label and an optional counter line. */
export function TextArea({ label, value, onChangeText, placeholder, maxLength, hint, hintTone = 'normal', editable = true }: TextAreaProps) {
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const [focused, setFocused] = useState(false);
  return (
    <View style={styles.container}>
      <Text variant="label">{label}</Text>
      <TextInput
        style={[styles.input, focused && styles.focused]}
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={colors.faint}
        selectionColor={colors.accent}
        multiline
        maxLength={maxLength}
        editable={editable}
        textAlignVertical="top"
        accessibilityLabel={label}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
      />
      {hint ? (
        <Text variant="caption" color={hintTone === 'danger' ? 'danger' : 'secondary'} tabular style={styles.hint}>
          {hint}
        </Text>
      ) : null}
    </View>
  );
}

const createStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    container: { gap: spacing.sm },
    input: {
      minHeight: 96,
      maxHeight: 160,
      backgroundColor: colors.bg,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: radius.lg,
      paddingHorizontal: spacing.lg,
      paddingVertical: spacing.md,
      ...fonts.body,
      fontSize: typography.fontSizes.md,
      color: colors.ink,
    },
    focused: { borderColor: colors.accent },
    hint: { textAlign: 'right' },
  });

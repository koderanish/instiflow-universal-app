import { useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';

import { Text } from '@teacher/components/ui/text';
import { fonts, radius, spacing, typography, useStyles, useTheme, type Theme } from '@teacher/theme';

export interface FieldInputProps {
  label: string;
  value: string;
  onChangeText: (text: string) => void;
  placeholder?: string;
  error?: string | null;
  /** Taller, top-aligned field for notes and messages. */
  multiline?: boolean;
  minHeight?: number;
  maxLength?: number;
  keyboardType?: 'default' | 'numeric' | 'decimal-pad';
  /** Small helper on the right of the label, e.g. a character counter. */
  hint?: string;
}

/** Themed text field that also supports multiline text and decimal keypads (the kit Input is single-line). */
export function FieldInput({
  label,
  value,
  onChangeText,
  placeholder,
  error,
  multiline = false,
  minHeight = 120,
  maxLength,
  keyboardType = 'default',
  hint,
}: FieldInputProps) {
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const [focused, setFocused] = useState(false);
  const hasError = Boolean(error);

  return (
    <View style={styles.container}>
      <View style={styles.labelRow}>
        <Text variant="label">{label}</Text>
        {hint ? <Text variant="caption" tabular>{hint}</Text> : null}
      </View>
      <View style={[styles.box, focused && styles.boxFocused, hasError && styles.boxError]}>
        <TextInput
          style={[styles.input, multiline && { minHeight, textAlignVertical: 'top' }]}
          value={value}
          onChangeText={onChangeText}
          placeholder={placeholder}
          placeholderTextColor={colors.faint}
          selectionColor={colors.accent}
          multiline={multiline}
          maxLength={maxLength}
          keyboardType={keyboardType}
          accessibilityLabel={label}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
        />
      </View>
      {hasError ? <Text variant="caption" style={styles.error}>{error}</Text> : null}
    </View>
  );
}

const createStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    container: { gap: spacing.sm },
    labelRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    box: {
      backgroundColor: colors.card,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: radius.lg,
      paddingHorizontal: spacing.lg,
    },
    boxFocused: { borderColor: colors.accent },
    boxError: { borderColor: colors.badFg },
    input: {
      minHeight: 52,
      paddingVertical: spacing.md,
      ...fonts.body,
      fontSize: typography.fontSizes.lg - 1,
      color: colors.ink,
      outlineWidth: 0,
    },
    error: { color: colors.badFg },
  });

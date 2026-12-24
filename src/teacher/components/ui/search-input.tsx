import { StyleSheet, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { useT } from '@teacher/i18n';
import { fonts, radius, spacing, typography, useStyles, useTheme, type Theme } from '@teacher/theme';

export interface SearchInputProps {
  value: string;
  onChangeText: (text: string) => void;
  placeholder?: string;
}

/** Search field with a magnifier icon, used to filter already-loaded lists. */
export function SearchInput({ value, onChangeText, placeholder }: SearchInputProps) {
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const t = useT();
  const hint = placeholder ?? t('common.search');
  return (
    <View style={styles.container}>
      <Ionicons name="search" size={18} color={colors.faint} />
      <TextInput
        style={styles.input}
        value={value}
        onChangeText={onChangeText}
        placeholder={hint}
        placeholderTextColor={colors.faint}
        selectionColor={colors.accent}
        autoCorrect={false}
        autoCapitalize="none"
        accessibilityLabel={hint}
      />
    </View>
  );
}

const createStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    container: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      minHeight: 48,
      backgroundColor: colors.card,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: radius.lg,
      paddingHorizontal: spacing.lg,
    },
    input: {
      flex: 1,
      paddingVertical: 10,
      ...fonts.body,
      fontSize: typography.fontSizes.md,
      color: colors.ink,
      outlineWidth: 0,
    },
  });

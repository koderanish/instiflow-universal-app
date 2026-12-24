import { useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import DateTimePicker from '@react-native-community/datetimepicker';

import { useT } from '@teacher/i18n';
import { PressableScale } from '@teacher/motion/pressable-scale';
import { radius, spacing, useStyles, useTheme, type Theme } from '@teacher/theme';
import { formatShortDate } from '@teacher/utils/format';
import { Text } from './text';

export interface DatePickerProps {
  label: string;
  value: Date | null;
  onChange: (date: Date | null) => void;
  /** Blocks selecting future dates (e.g. attendance days). */
  maximumDate?: Date;
  disabled?: boolean;
}

/**
 * Date picker wrapping @react-native-community/datetimepicker (Expo-compatible).
 * Renders a field-style trigger; on iOS uses the compact inline picker dialog.
 */
export function DatePicker({ label, value, onChange, maximumDate, disabled }: DatePickerProps) {
  const styles = useStyles(createStyles);
  const { isDark } = useTheme();
  const t = useT();
  const [open, setOpen] = useState(false);
  const display = value ? formatShortDate(value.toISOString()) : null;

  const handleChange = (_event: unknown, date?: Date) => {
    if (Platform.OS === 'android') setOpen(false);
    if (date) onChange(date);
  };

  return (
    <View style={styles.container}>
      <Text variant="label">{label}</Text>
      <PressableScale
        onPress={() => !disabled && setOpen(true)}
        scaleTo={0.985}
        style={styles.trigger}
        accessibilityRole="button"
        accessibilityLabel={label}
        disabled={disabled}
      >
        <Text variant="body" color={display ? 'primary' : 'muted'}>
          {display ?? t('common.selectDate')}
        </Text>
      </PressableScale>

      {open ? (
        <DateTimePicker
          value={value ?? new Date()}
          mode="date"
          display="default"
          themeVariant={isDark ? 'dark' : 'light'}
          maximumDate={maximumDate}
          onChange={handleChange}
        />
      ) : null}
    </View>
  );
}

const createStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    container: {
      gap: spacing.sm,
    },
    trigger: {
      minHeight: 52,
      justifyContent: 'center',
      backgroundColor: colors.card,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: radius.lg,
      paddingHorizontal: spacing.lg,
    },
  });

import { useState } from 'react';
import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, View } from 'react-native';

import { useT } from '@teacher/i18n';
import { PressableScale } from '@teacher/motion/pressable-scale';
import { radius, spacing, useStyles, useTheme, type Theme } from '@teacher/theme';
import { BottomSheet } from './bottom-sheet';
import { Text } from './text';

export interface SelectOption {
  label: string;
  value: string;
  /** Shown but not selectable (e.g. a full bus route). */
  disabled?: boolean;
  /** Short reason shown under a disabled option. */
  hint?: string;
}

export interface SelectProps {
  label: string;
  value: string | null;
  options: SelectOption[];
  onSelect: (value: string) => void;
  placeholder?: string;
  disabled?: boolean;
}

/**
 * Lightweight option picker backed by a bottom sheet. Designed for short,
 * static option lists (e.g. filters), not for large datasets.
 */
export function Select({ label, value, options, onSelect, placeholder, disabled }: SelectProps) {
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const t = useT();
  const [open, setOpen] = useState(false);
  const selected = options.find((option) => option.value === value);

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
        <Text variant="body" color={selected ? 'primary' : 'muted'}>
          {selected?.label ?? placeholder ?? t('common.select')}
        </Text>
        <Ionicons name="chevron-down" size={18} color={colors.faint} />
      </PressableScale>

      <BottomSheet visible={open} onClose={() => setOpen(false)} title={label}>
        {options.map((option) => {
          const isSelected = option.value === value;
          return (
            <PressableScale
              key={option.value}
              scaleTo={0.985}
              style={[styles.option, option.disabled && styles.optionDisabled]}
              disabled={option.disabled}
              onPress={() => {
                if (option.disabled) return;
                onSelect(option.value);
                setOpen(false);
              }}
              accessibilityRole="button"
              accessibilityLabel={option.hint ? `${option.label}. ${option.hint}` : option.label}
              accessibilityState={{ selected: isSelected, disabled: !!option.disabled }}
            >
              <View style={styles.optionText}>
                <Text variant="body" color={option.disabled ? 'muted' : isSelected ? 'primaryColor' : 'primary'} style={isSelected ? styles.selectedText : undefined}>
                  {option.label}
                </Text>
                {option.hint ? (
                  <Text variant="caption" color="danger">
                    {option.hint}
                  </Text>
                ) : null}
              </View>
              {isSelected ? <Ionicons name="checkmark" size={18} color={colors.accentInk} /> : null}
            </PressableScale>
          );
        })}
      </BottomSheet>
    </View>
  );
}

const createStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    container: {
      gap: spacing.sm,
    },
    trigger: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      minHeight: 52,
      backgroundColor: colors.card,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: radius.lg,
      paddingHorizontal: spacing.lg,
    },
    option: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      minHeight: 48,
      paddingVertical: spacing.md,
      paddingHorizontal: spacing.sm,
      borderBottomWidth: 1,
      borderBottomColor: colors.divider,
    },
    selectedText: {
      fontWeight: '600',
    },
    optionText: {
      flex: 1,
      flexShrink: 1,
      gap: 2,
    },
    optionDisabled: {
      opacity: 0.55,
    },
  });

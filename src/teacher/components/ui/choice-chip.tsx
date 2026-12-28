import { StyleSheet, type PressableProps } from 'react-native';

import { PressableScale } from '@teacher/motion/pressable-scale';
import { fonts, useStyles, type Theme } from '@teacher/theme';
import { Text } from './text';

export interface ChoiceChipProps {
  label: string;
  selected: boolean;
  onPress: () => void;
  accessibilityLabel?: string;
  onLayout?: PressableProps['onLayout'];
}

/** A pill for picking one option out of a few (appearance, language, filters). At least 44pt tall. */
export function ChoiceChip({ label, selected, onPress, accessibilityLabel, onLayout }: ChoiceChipProps) {
  const styles = useStyles(createStyles);
  return (
    <PressableScale
      accessibilityRole="radio"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ selected, checked: selected }}
      haptic={selected ? false : 'tap'}
      onPress={onPress}
      onLayout={onLayout}
      style={[styles.chip, selected && styles.chipSelected]}
    >
      <Text numberOfLines={1} style={[styles.label, selected && styles.labelSelected]}>
        {label}
      </Text>
    </PressableScale>
  );
}

const createStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    chip: {
      minHeight: 44,
      paddingHorizontal: 16,
      borderRadius: 22,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.card,
      alignItems: 'center',
      justifyContent: 'center',
    },
    chipSelected: {
      borderColor: colors.accentTint,
      backgroundColor: colors.accentTint,
    },
    label: {
      ...fonts.semibold,
      fontSize: 15,
      color: colors.muted,
    },
    labelSelected: {
      color: colors.accentInk,
    },
  });

import { Ionicons } from '@expo/vector-icons';
import { ActivityIndicator, StyleSheet, Text as RNText, View } from 'react-native';
import type { ComponentProps } from 'react';

import { onColour } from '@teacher/branding/rules';
import { PressableScale } from '@teacher/motion/pressable-scale';
import { fonts, radius, typography, useStyles, useTheme, useThemed, type Theme } from '@teacher/theme';

type IoniconName = ComponentProps<typeof Ionicons>['name'];

export interface ButtonProps {
  label: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'danger' | 'ghost';
  size?: 'sm' | 'md';
  icon?: IoniconName;
  loading?: boolean;
  disabled?: boolean;
  fullWidth?: boolean;
}

type Variant = NonNullable<ButtonProps['variant']>;

const contentColors = ({ colors }: Theme): Record<Variant, string> => ({
  primary: colors.onAccent,
  secondary: colors.accentInk,
  danger: onColour(colors.badFg),
  ghost: colors.accentInk,
});

/** Pill button: shrinks slightly under the finger and gives a haptic tick when the device supports it. */
export function Button({
  label,
  onPress,
  variant = 'primary',
  size = 'md',
  icon,
  loading = false,
  disabled = false,
  fullWidth = false,
}: ButtonProps) {
  const styles = useStyles(createStyles);
  const { isDark, colors } = useTheme();
  const baseColor = useThemed(contentColors)[variant];
  const isDisabled = disabled || loading;
  const color =
    variant === 'primary' && isDisabled && !loading
      ? isDark
        ? colors.ink
        : '#FFFFFF'
      : baseColor;
  const iconSize = size === 'sm' ? 14 : 16;

  return (
    <PressableScale
      onPress={onPress}
      disabled={isDisabled}
      haptic={variant === 'primary' || variant === 'danger' ? 'press' : 'tap'}
      scaleTo={0.97}
      style={[
        styles.base,
        styles[size],
        styles[variant],
        variant === 'primary' && isDisabled && !loading && (isDark ? styles.primaryDisabledDark : styles.primaryDisabledLight),
        fullWidth && styles.fullWidth,
      ]}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: isDisabled, busy: loading }}
    >
      {loading ? (
        <ActivityIndicator color={color} size="small" />
      ) : (
        <View style={styles.row}>
          {icon ? <Ionicons name={icon} size={iconSize} color={color} /> : null}
          <RNText maxFontSizeMultiplier={1.3} style={[styles.label, size === 'sm' && styles.labelSm, { color }]}>
            {label}
          </RNText>
        </View>
      )}
    </PressableScale>
  );
}

const createStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    base: { borderRadius: radius.full, alignItems: 'center', justifyContent: 'center', alignSelf: 'flex-start' },
    md: { minHeight: 52, paddingHorizontal: 24 },
    sm: { minHeight: 38, paddingHorizontal: 16 },
    primary: { backgroundColor: colors.accent },
    primaryDisabledDark: { backgroundColor: '#5B3328' },
    primaryDisabledLight: { backgroundColor: '#C9B8B0' },
    secondary: { backgroundColor: colors.accentTint },
    danger: { backgroundColor: colors.badFg },
    ghost: { backgroundColor: 'transparent' },
    fullWidth: { alignSelf: 'stretch' },
    row: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    label: { ...fonts.bold, fontSize: typography.fontSizes.lg - 1 },
    labelSm: { ...fonts.semibold, fontSize: typography.fontSizes.sm },
  });

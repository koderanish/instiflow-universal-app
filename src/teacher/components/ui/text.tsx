import { Text as RNText, type AccessibilityRole, type StyleProp, type TextStyle } from 'react-native';
import type { PropsWithChildren } from 'react';

import { fonts, typography, useThemed, type Theme } from '@teacher/theme';

type TextVariant = 'display' | 'title' | 'body' | 'caption' | 'label';
type TextColor = 'primary' | 'secondary' | 'muted' | 'inverse' | 'danger' | 'primaryColor';

export interface TextProps {
  variant?: TextVariant;
  color?: TextColor;
  /** Keeps digits the same width so changing numbers (marks, counts) do not jiggle. */
  tabular?: boolean;
  numberOfLines?: number;
  adjustsFontSizeToFit?: boolean;
  minimumFontScale?: number;
  accessibilityRole?: AccessibilityRole;
  style?: StyleProp<TextStyle>;
}

const createVariants = ({ colors }: Theme) => ({
  display: { ...fonts.bold, fontSize: typography.fontSizes.display, lineHeight: 34, letterSpacing: -0.5, color: colors.ink },
  title: { ...fonts.semibold, fontSize: typography.fontSizes.xl, lineHeight: 26, letterSpacing: -0.3, color: colors.ink },
  body: { fontSize: typography.fontSizes.md, lineHeight: 21, color: colors.ink },
  caption: { fontSize: typography.fontSizes.sm, lineHeight: 18, color: colors.muted },
  label: { ...fonts.semibold, fontSize: typography.fontSizes.sm, lineHeight: 18, color: colors.ink },
});

const createColors = ({ colors }: Theme): Record<TextColor, TextStyle> => ({
  primary: { color: colors.ink },
  secondary: { color: colors.muted },
  muted: { color: colors.faint },
  inverse: { color: '#FFFFFF' },
  danger: { color: colors.badFg },
  primaryColor: { color: colors.accentInk },
});

const tabularStyle: TextStyle = { fontVariant: ['tabular-nums'] };

/**
 * Themed text. Each variant brings its own colour (ink, or muted for `caption`); pass `color` to override it.
 */
export function Text({
  variant = 'body',
  color,
  tabular,
  numberOfLines,
  adjustsFontSizeToFit,
  minimumFontScale,
  accessibilityRole,
  style,
  children,
}: PropsWithChildren<TextProps>) {
  const variants = useThemed(createVariants);
  const palette = useThemed(createColors);
  return (
    <RNText
      numberOfLines={numberOfLines}
      adjustsFontSizeToFit={adjustsFontSizeToFit}
      minimumFontScale={minimumFontScale}
      accessibilityRole={accessibilityRole}
      style={[variants[variant], color ? palette[color] : null, tabular ? tabularStyle : null, style]}
    >
      {children}
    </RNText>
  );
}

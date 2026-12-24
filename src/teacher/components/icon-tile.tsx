import { Ionicons } from '@expo/vector-icons';
import type { ComponentProps } from 'react';
import { View } from 'react-native';

import { useTheme, type Palette } from '@teacher/theme';

export type IconName = ComponentProps<typeof Ionicons>['name'];
export type Tone = 'accent' | 'good' | 'warn' | 'bad' | 'neutral';

/** Background and icon colours for a tone, taken from the active (light or dark) palette. */
export function toneColors(colors: Palette, tone: Tone): { bg: string; fg: string } {
  switch (tone) {
    case 'good':
      return { bg: colors.goodBg, fg: colors.goodFg };
    case 'warn':
      return { bg: colors.warnBg, fg: colors.warnFg };
    case 'bad':
      return { bg: colors.badBg, fg: colors.badFg };
    case 'neutral':
      return { bg: colors.divider, fg: colors.muted };
    case 'accent':
      return { bg: colors.accentTint, fg: colors.accentInk };
  }
}

/** Rounded square holding an icon, coloured by tone. Decorative: hidden from screen readers. */
export function IconTile({ icon, tone = 'accent', size = 40 }: { icon: IconName; tone?: Tone; size?: number }) {
  const { colors } = useTheme();
  const { bg, fg } = toneColors(colors, tone);
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no"
      style={{ width: size, height: size, borderRadius: size * 0.32, backgroundColor: bg, alignItems: 'center', justifyContent: 'center' }}
    >
      <Ionicons name={icon} size={Math.round(size * 0.48)} color={fg} />
    </View>
  );
}

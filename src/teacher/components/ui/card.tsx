import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import type { PropsWithChildren } from 'react';

import { radius, spacing, useStyles, type Theme } from '@teacher/theme';

export interface CardProps {
  padded?: boolean;
  /** Larger corner radius and padding for the main card on a screen. */
  hero?: boolean;
  style?: StyleProp<ViewStyle>;
}

/** Rounded surface with a soft shadow used to group related content. */
export function Card({ children, padded = true, hero, style }: PropsWithChildren<CardProps>) {
  const styles = useStyles(createStyles);
  return <View style={[styles.card, padded && styles.padded, hero && styles.hero, style]}>{children}</View>;
}

const createStyles = ({ colors, shadow }: Theme) =>
  StyleSheet.create({
    card: {
      backgroundColor: colors.card,
      borderRadius: radius.card,
      ...shadow.card,
    },
    padded: {
      padding: spacing.xl,
    },
    hero: {
      borderRadius: radius.hero,
      padding: spacing.xxl,
    },
  });

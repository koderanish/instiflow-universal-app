import type { PropsWithChildren } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { spacing, useStyles, type Theme } from '@teacher/theme';

/** Sticky footer for forms: a hairline above the primary action, clear of the home indicator. */
export function ActionBar({ children }: PropsWithChildren) {
  const styles = useStyles(createStyles);
  const insets = useSafeAreaInsets();
  return <View style={[styles.bar, { paddingBottom: Math.max(insets.bottom, spacing.md) }]}>{children}</View>;
}

const createStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    bar: {
      gap: spacing.sm,
      paddingHorizontal: spacing.xl,
      paddingTop: spacing.md,
      backgroundColor: colors.bg,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: colors.border,
    },
  });

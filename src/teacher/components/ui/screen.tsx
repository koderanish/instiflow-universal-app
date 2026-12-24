import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { PropsWithChildren } from 'react';

import { spacing, useStyles, useTheme, type Theme } from '@teacher/theme';

export interface ScreenProps {
  /** Applies standard horizontal padding and vertical rhythm. */
  padded?: boolean;
  /** When true the content scrolls (default). */
  scrollable?: boolean;
  backgroundColor?: string;
  /** Pull to refresh (only when scrollable). */
  refreshing?: boolean;
  onRefresh?: () => void;
}

/**
 * Safe-area-aware screen container respecting notches and system bars, on the themed background.
 * Every screen should be wrapped in Screen to get consistent layout.
 * For a large collapsing title use `CollapsingScreen` instead.
 */
export function Screen({
  children,
  padded = true,
  scrollable = true,
  backgroundColor,
  refreshing,
  onRefresh,
}: PropsWithChildren<ScreenProps>) {
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const containerStyle = [
    styles.container,
    { paddingTop: insets.top, paddingBottom: insets.bottom + spacing.sm },
    backgroundColor ? { backgroundColor } : null,
  ];

  if (scrollable) {
    return (
      <ScrollView
        style={containerStyle}
        contentContainerStyle={padded ? styles.paddedContent : undefined}
        keyboardShouldPersistTaps="handled"
        refreshControl={onRefresh ? <RefreshControl refreshing={!!refreshing} onRefresh={onRefresh} tintColor={colors.accent} /> : undefined}
      >
        {children}
      </ScrollView>
    );
  }

  return (
    <View style={containerStyle}>
      {padded ? <View style={styles.paddedContent}>{children}</View> : children}
    </View>
  );
}

const createStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: colors.bg,
    },
    paddedContent: {
      paddingHorizontal: spacing.xl,
      paddingBottom: spacing.xl,
      flexGrow: 1,
    },
  });

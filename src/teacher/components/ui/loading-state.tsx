import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { useT } from '@teacher/i18n';
import { spacing, useStyles, useTheme, type Theme } from '@teacher/theme';
import { Text } from './text';

export interface LoadingStateProps {
  label?: string;
}

/** Centered inline loading indicator for section-level loading. */
export function LoadingState({ label }: LoadingStateProps) {
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const t = useT();
  const text = label ?? t('common.loading');
  return (
    <View accessibilityRole="progressbar" accessibilityLabel={text} style={styles.container}>
      <ActivityIndicator size="small" color={colors.accent} />
      <Text variant="caption">{text}</Text>
    </View>
  );
}

/** Full-screen loading used during authentication restoration. */
export function FullScreenLoading() {
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const t = useT();
  return (
    <View accessibilityRole="progressbar" accessibilityLabel={t('common.loading')} style={[styles.container, styles.fullScreen]}>
      <ActivityIndicator size="large" color={colors.accent} />
    </View>
  );
}

const createStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    container: {
      alignItems: 'center',
      justifyContent: 'center',
      gap: spacing.sm,
      paddingVertical: spacing.xxxl,
    },
    fullScreen: {
      flex: 1,
      paddingVertical: 0,
      backgroundColor: colors.bg,
    },
  });

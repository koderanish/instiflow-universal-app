import { useRouter } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Animated from 'react-native-reanimated';

import { useT } from '@teacher/i18n';
import { enterFade } from '@teacher/motion/presets';
import { spacing, useStyles, useTheme, type Theme } from '@teacher/theme';
import { toUserFacingError } from '@teacher/utils/errors';
import { Button } from './button';
import { Text } from './text';

export interface ErrorStateProps {
  error: unknown;
  onRetry?: () => void;
}

/**
 * Shown when an API-driven screen fails to load. Renders a teacher-friendly
 * message (never the raw backend error) and an optional retry action.
 */
export function ErrorState({ error, onRetry }: ErrorStateProps) {
  const router = useRouter();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const t = useT();
  const userError = toUserFacingError(error, t);
  const canRetry = Boolean(onRetry) && userError.canRetry;

  return (
    <Animated.View entering={enterFade()} style={styles.container}>
      <View accessibilityElementsHidden importantForAccessibility="no" style={styles.iconCircle}>
        <Ionicons
          name={
            userError.action === 'change_password'
              ? 'key-outline'
              : userError.canRetry
                ? 'cloud-offline-outline'
                : 'lock-closed-outline'
          }
          size={28}
          color={colors.badFg}
        />
      </View>
      <Text variant="title" style={styles.centered}>{userError.title}</Text>
      <Text variant="caption" style={styles.centered}>{userError.message}</Text>
      {userError.action === 'change_password' ? (
        <View style={styles.action}>
          <Button
            label={t('errors.passwordChangeCta')}
            onPress={() => router.push('/teacher/(app)/change-password')}
            size="sm"
          />
        </View>
      ) : canRetry ? (
        <View style={styles.action}>
          <Button label={t('common.tryAgain')} onPress={onRetry ?? (() => undefined)} variant="secondary" size="sm" />
        </View>
      ) : null}
    </Animated.View>
  );
}

const createStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    container: {
      alignItems: 'center',
      gap: spacing.sm,
      paddingVertical: spacing.xxxl,
      paddingHorizontal: spacing.lg,
    },
    iconCircle: {
      width: 64,
      height: 64,
      borderRadius: 22,
      backgroundColor: colors.badBg,
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: spacing.xs,
    },
    centered: {
      textAlign: 'center',
    },
    action: {
      marginTop: spacing.sm,
    },
  });

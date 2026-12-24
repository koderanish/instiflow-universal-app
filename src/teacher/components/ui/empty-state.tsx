import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Animated, { cancelAnimation, Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withSequence, withTiming } from 'react-native-reanimated';
import type { ComponentProps } from 'react';

import { enterFade } from '@teacher/motion/presets';
import { radius, spacing, useStyles, useTheme, type Theme } from '@teacher/theme';
import { Button } from './button';
import { Text } from './text';

type IoniconName = ComponentProps<typeof Ionicons>['name'];

export interface EmptyStateProps {
  title: string;
  message: string;
  icon?: IoniconName;
  /** Optional action, e.g. a retry or navigation CTA. */
  actionLabel?: string;
  onAction?: () => void;
}

/** Shown when a query succeeds but there is no data to display. A friendly floating icon and at most one action. */
export function EmptyState({ title, message, icon = 'folder-open-outline', actionLabel, onAction }: EmptyStateProps) {
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const reduced = useReducedMotion();
  const bob = useSharedValue(0);

  useEffect(() => {
    if (reduced) return undefined;
    bob.set(
      withRepeat(
        withSequence(withTiming(-6, { duration: 1400, easing: Easing.inOut(Easing.quad) }), withTiming(0, { duration: 1400, easing: Easing.inOut(Easing.quad) })),
        -1,
        false,
      ),
    );
    return () => cancelAnimation(bob);
  }, [bob, reduced]);

  const floatStyle = useAnimatedStyle(() => ({ transform: [{ translateY: bob.get() }] }));

  return (
    <Animated.View entering={enterFade()} style={styles.container}>
      <View accessibilityElementsHidden importantForAccessibility="no" style={styles.art}>
        <View style={styles.ringOuter} />
        <View style={styles.ringInner} />
        <View style={[styles.dot, styles.dotA]} />
        <View style={[styles.dot, styles.dotB]} />
        <Animated.View style={[styles.iconCircle, floatStyle]}>
          <Ionicons name={icon} size={34} color={colors.accentInk} />
        </Animated.View>
      </View>
      <Text variant="title" style={styles.centered}>{title}</Text>
      <Text variant="caption" style={styles.centered}>{message}</Text>
      {actionLabel && onAction ? (
        <View style={styles.action}>
          <Button label={actionLabel} onPress={onAction} variant="primary" size="sm" />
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
    art: {
      width: 136,
      height: 136,
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: spacing.md,
    },
    ringOuter: {
      position: 'absolute',
      width: 136,
      height: 136,
      borderRadius: radius.full,
      backgroundColor: colors.accentTint,
      opacity: 0.45,
    },
    ringInner: {
      position: 'absolute',
      width: 104,
      height: 104,
      borderRadius: radius.full,
      backgroundColor: colors.accentTint,
      opacity: 0.8,
    },
    iconCircle: {
      width: 72,
      height: 72,
      borderRadius: radius.xl,
      backgroundColor: colors.card,
      alignItems: 'center',
      justifyContent: 'center',
    },
    dot: {
      position: 'absolute',
      borderRadius: radius.full,
      backgroundColor: colors.accent,
    },
    dotA: { width: 10, height: 10, top: 10, right: 16, opacity: 0.55 },
    dotB: { width: 6, height: 6, bottom: 14, left: 12, opacity: 0.4 },
    centered: {
      textAlign: 'center',
    },
    action: {
      marginTop: spacing.md,
    },
  });

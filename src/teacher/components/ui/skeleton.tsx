import { useEffect } from 'react';
import { StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, { cancelAnimation, Easing, interpolate, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';

import { radius, spacing, useStyles, useTheme, type Theme } from '@teacher/theme';

export interface SkeletonProps {
  width?: number | `${number}%`;
  height?: number;
  rounded?: boolean;
}

/** Placeholder block with a soft light sweep while content loads. Never renders fake content. */
export function Skeleton({ width, height = 16, rounded = false }: SkeletonProps) {
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const reduced = useReducedMotion();
  const sweep = useSharedValue(0);
  const blockWidth = useSharedValue(0);

  useEffect(() => {
    if (reduced) return undefined;
    sweep.set(withRepeat(withTiming(1, { duration: 1300, easing: Easing.inOut(Easing.quad) }), -1, false));
    return () => cancelAnimation(sweep);
  }, [sweep, reduced]);

  const onLayout = (event: LayoutChangeEvent) => {
    blockWidth.set(event.nativeEvent.layout.width);
  };

  const shimmer = useAnimatedStyle(() => ({
    transform: [{ translateX: interpolate(sweep.get(), [0, 1], [-blockWidth.get(), blockWidth.get()]) }],
  }));

  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no"
      onLayout={onLayout}
      style={[styles.block, { width, height }, rounded && styles.rounded]}
    >
      {reduced ? null : (
        <Animated.View style={[StyleSheet.absoluteFill, shimmer]}>
          <LinearGradient
            colors={[`${colors.card}00`, `${colors.card}B3`, `${colors.card}00`]}
            start={{ x: 0, y: 0.5 }}
            end={{ x: 1, y: 0.5 }}
            style={StyleSheet.absoluteFill}
          />
        </Animated.View>
      )}
    </View>
  );
}

/** Standard skeleton for a list item row: avatar circle plus two lines, on a card. */
export function SkeletonListItem() {
  const styles = useStyles(createStyles);
  return (
    <View style={styles.listItem}>
      <Skeleton width={44} height={44} rounded />
      <View style={styles.lines}>
        <Skeleton width="60%" height={14} />
        <Skeleton width="40%" height={12} />
      </View>
    </View>
  );
}

/** A stack of skeleton rows for a loading list. */
export function SkeletonList({ count = 5, label }: { count?: number; label?: string }) {
  const styles = useStyles(createStyles);
  return (
    <View accessibilityRole="progressbar" accessibilityLabel={label} style={styles.stack}>
      {Array.from({ length: count }, (_, i) => (
        <SkeletonListItem key={i} />
      ))}
    </View>
  );
}

const createStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    block: {
      backgroundColor: colors.border,
      borderRadius: radius.sm,
      overflow: 'hidden',
    },
    rounded: {
      borderRadius: radius.full,
    },
    listItem: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md,
      padding: spacing.lg,
      backgroundColor: colors.card,
      borderRadius: radius.card,
    },
    lines: {
      flex: 1,
      gap: spacing.sm,
    },
    stack: {
      gap: spacing.sm,
    },
  });

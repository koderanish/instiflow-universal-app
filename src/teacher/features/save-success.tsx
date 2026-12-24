import { useEffect } from 'react';
import { StyleSheet } from 'react-native';
import Animated from 'react-native-reanimated';

import { Button, Text } from '@teacher/components/ui';
import { successHaptic } from '@teacher/motion/haptics';
import { enterFade, enterRise } from '@teacher/motion/presets';
import { SuccessBurst } from '@teacher/motion/success-burst';
import { spacing, useStyles, useTheme, type Theme } from '@teacher/theme';

export type SaveSuccessProps = {
  title: string;
  subtitle: string;
  doneLabel: string;
  onDone: () => void;
  secondaryLabel?: string;
  onSecondary?: () => void;
  /** When set, `onDone` runs by itself after this many milliseconds. */
  autoCloseMs?: number;
};

/** Full-screen "saved" moment shared by attendance and marks: a drawn check, one line, one button. */
export function SaveSuccess({ title, subtitle, doneLabel, onDone, secondaryLabel, onSecondary, autoCloseMs }: SaveSuccessProps) {
  const styles = useStyles(createStyles);
  const { colors } = useTheme();

  useEffect(() => {
    successHaptic();
  }, []);

  useEffect(() => {
    if (autoCloseMs === undefined) return undefined;
    const timer = setTimeout(onDone, autoCloseMs);
    return () => clearTimeout(timer);
  }, [autoCloseMs, onDone]);

  return (
    <Animated.View entering={enterFade()} style={styles.overlay}>
      <SuccessBurst background={colors.goodBg} foreground={colors.goodFg} />
      <Animated.View entering={enterRise(2)} style={styles.texts} accessibilityLiveRegion="polite">
        <Text variant="title" style={styles.center}>
          {title}
        </Text>
        <Text variant="caption" style={styles.center}>
          {subtitle}
        </Text>
      </Animated.View>
      <Animated.View entering={enterRise(3)} style={styles.actions}>
        <Button label={doneLabel} onPress={onDone} fullWidth />
        {secondaryLabel && onSecondary ? <Button label={secondaryLabel} onPress={onSecondary} variant="secondary" fullWidth /> : null}
      </Animated.View>
    </Animated.View>
  );
}

const createStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    overlay: {
      position: 'absolute',
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      zIndex: 10,
      alignItems: 'center',
      justifyContent: 'center',
      gap: spacing.xl,
      padding: spacing.xxl,
      backgroundColor: colors.bg,
    },
    texts: { gap: spacing.xs, alignItems: 'center' },
    center: { textAlign: 'center' },
    actions: { alignSelf: 'stretch', gap: spacing.sm },
  });

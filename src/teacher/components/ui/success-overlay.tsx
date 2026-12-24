import { useEffect } from 'react';
import { StyleSheet } from 'react-native';
import Animated from 'react-native-reanimated';

import { enterFade, exitFade } from '@teacher/motion/presets';
import { successHaptic } from '@teacher/motion/haptics';
import { spacing, useStyles, type Theme } from '@teacher/theme';
import { SuccessCheck } from './success-check';
import { Text } from './text';

export interface SuccessOverlayProps {
  visible: boolean;
  title: string;
  message?: string;
  /** Called once the confirmation has been on screen for `durationMs`. */
  onDone: () => void;
  durationMs?: number;
}

/** Full-screen confirmation shown right after a create action succeeds: drawn tick, short title, then it gets out of the way. */
export function SuccessOverlay({ visible, title, message, onDone, durationMs = 1400 }: SuccessOverlayProps) {
  const styles = useStyles(createStyles);

  useEffect(() => {
    if (!visible) return undefined;
    successHaptic();
    const timer = setTimeout(onDone, durationMs);
    return () => clearTimeout(timer);
  }, [visible, onDone, durationMs]);

  if (!visible) return null;
  return (
    <Animated.View entering={enterFade()} exiting={exitFade} style={styles.overlay} accessibilityLiveRegion="polite">
      <SuccessCheck />
      <Text variant="title" style={styles.text}>
        {title}
      </Text>
      {message ? (
        <Text variant="caption" style={styles.text}>
          {message}
        </Text>
      ) : null}
    </Animated.View>
  );
}

const createStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    overlay: {
      ...StyleSheet.absoluteFill,
      zIndex: 10,
      alignItems: 'center',
      justifyContent: 'center',
      gap: spacing.sm,
      padding: spacing.xl,
      backgroundColor: colors.bg,
    },
    text: { textAlign: 'center' },
  });

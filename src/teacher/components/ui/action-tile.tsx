import { StyleSheet } from 'react-native';
import Animated, { LinearTransition } from 'react-native-reanimated';

import { IconTile, type IconName, type Tone } from '@teacher/components/icon-tile';
import { enterRise, layoutTransition } from '@teacher/motion/presets';
import { PressableScale } from '@teacher/motion/pressable-scale';
import { radius, spacing, useStyles, type Theme } from '@teacher/theme';
import { Text } from './text';

export interface ActionTileProps {
  label: string;
  icon: IconName;
  onPress: () => void;
  /** Accent is for the one primary thing on a screen. Everything else stays neutral. */
  tone?: Extract<Tone, 'accent' | 'neutral'>;
  /** Position in the grid, for the staggered entrance. */
  index?: number;
}

/** Large, simple square tile with one icon and one short label. Sits in a two-column grid. */
export function ActionTile({ label, icon, onPress, tone = 'neutral', index }: ActionTileProps) {
  const styles = useStyles(createStyles);
  return (
    <Animated.View
      entering={index === undefined ? undefined : enterRise(index)}
      layout={layoutTransition}
      style={styles.cell}
    >
      <PressableScale onPress={onPress} accessibilityRole="button" accessibilityLabel={label} scaleTo={0.96} style={styles.tile}>
        <IconTile icon={icon} tone={tone} size={48} />
        <Text variant="label" numberOfLines={1} style={styles.label}>
          {label}
        </Text>
      </PressableScale>
    </Animated.View>
  );
}

const createStyles = ({ colors, shadow }: Theme) =>
  StyleSheet.create({
    cell: {
      flexBasis: '47%',
      flexGrow: 1,
    },
    tile: {
      minHeight: 112,
      alignItems: 'flex-start',
      justifyContent: 'space-between',
      padding: spacing.lg,
      backgroundColor: colors.card,
      borderRadius: radius.card,
      ...shadow.card,
    },
    label: {
      fontSize: 16,
    },
  });

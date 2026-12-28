import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, View } from 'react-native';
import Animated, { LinearTransition } from 'react-native-reanimated';

import { enterRise, exitFade, layoutTransition } from '@teacher/motion/presets';
import { PressableScale } from '@teacher/motion/pressable-scale';
import { layout, radius, spacing, useStyles, useTheme, type Theme } from '@teacher/theme';
import { Text } from './text';

export interface ListItemProps {
  title: string;
  subtitle?: string | null;
  onPress?: () => void;
  left?: React.ReactNode;
  right?: React.ReactNode;
  /** Extra content under the subtitle, such as badges. */
  footer?: React.ReactNode;
  /** Adds a chevron when the item is pressable. Defaults to true. */
  showChevron?: boolean;
  /** Position in the list. When set, the row rises in on mount, staggered by index (first six only). Leave unset for rows that appear after the first render so they do not replay the entrance. */
  index?: number;
}

/** Single tappable row used in lists and menus. */
export function ListItem({ title, subtitle, onPress, left, right, footer, showChevron = true, index }: ListItemProps) {
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const content = (
    <View style={styles.row}>
      {left}
      <View style={styles.texts}>
        <Text variant="body" style={styles.title}>
          {title}
        </Text>
        {subtitle ? <Text variant="caption">{subtitle}</Text> : null}
        {footer}
      </View>
      {right}
      {onPress && showChevron ? <Ionicons name="chevron-forward" size={18} color={colors.faint} /> : null}
    </View>
  );

  const item = onPress ? (
    <PressableScale onPress={onPress} scaleTo={0.985} style={styles.card} accessibilityRole="button">
      {content}
    </PressableScale>
  ) : (
    <View style={styles.card}>{content}</View>
  );

  return (
    <Animated.View entering={index === undefined ? undefined : enterRise(index)} exiting={exitFade} layout={layoutTransition}>
      {item}
    </Animated.View>
  );
}

const createStyles = ({ colors, shadow }: Theme) =>
  StyleSheet.create({
    card: {
      backgroundColor: colors.card,
      borderRadius: radius.card,
      marginBottom: spacing.sm + 2,
      ...shadow.card,
    },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md + 2,
      minHeight: layout.listItemMinHeight,
      paddingHorizontal: spacing.lg + 2,
      paddingVertical: spacing.md + 2,
    },
    texts: {
      flex: 1,
      gap: 2,
    },
    title: {
      fontWeight: '600',
    },
  });

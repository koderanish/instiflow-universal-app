import { StyleSheet, Text as RNText, View } from 'react-native';

import { fonts, radius, spacing, useStyles, type Theme } from '@teacher/theme';
import { getInitials } from '@teacher/utils/format';
import { Text } from './text';

export interface AvatarProps {
  name: string;
  size?: number;
}

/** Initials avatar derived from a real user name (no images fabricated). */
export function Avatar({ name, size = 44 }: AvatarProps) {
  const styles = useStyles(createStyles);
  return (
    <View accessibilityElementsHidden importantForAccessibility="no" style={[styles.circle, { width: size, height: size }]}>
      <RNText style={[styles.initials, { fontSize: Math.round(size * 0.36) }]}>
        {getInitials(name)}
      </RNText>
    </View>
  );
}

/** Section heading with optional action element on the right. */
export function SectionHeader({ title, action }: { title: string; action?: React.ReactNode }) {
  const styles = useStyles(createStyles);
  return (
    <View style={styles.sectionHeader}>
      <Text variant="label" style={styles.sectionTitle}>
        {title}
      </Text>
      {action}
    </View>
  );
}

const createStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    circle: {
      borderRadius: radius.full,
      backgroundColor: colors.accentTint,
      alignItems: 'center',
      justifyContent: 'center',
    },
    initials: {
      ...fonts.bold,
      color: colors.accentInk,
    },
    sectionHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginTop: spacing.lg,
      marginBottom: spacing.sm,
    },
    sectionTitle: {
      marginHorizontal: spacing.xs,
    },
  });

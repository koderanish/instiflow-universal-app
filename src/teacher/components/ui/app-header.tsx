import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, View } from 'react-native';

import { useT } from '@teacher/i18n';
import { PressableScale } from '@teacher/motion/pressable-scale';
import { spacing, useStyles, useTheme, type Theme } from '@teacher/theme';
import { Text } from './text';

export interface AppHeaderProps {
  title: string;
  subtitle?: string;
  /** When provided, renders a back button that calls onBack. */
  onBack?: () => void;
  right?: React.ReactNode;
}

/** Round back button used by headers (44pt hit area). */
export function BackButton({ onBack }: { onBack: () => void }) {
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const t = useT();
  return (
    <PressableScale accessibilityRole="button" accessibilityLabel={t('common.back')} onPress={onBack} hitSlop={8} style={styles.backButton}>
      <Ionicons name="chevron-back" size={22} color={colors.ink} />
    </PressableScale>
  );
}

/** Consistent screen header with optional back navigation and trailing action. */
export function AppHeader({ title, subtitle, onBack, right }: AppHeaderProps) {
  const styles = useStyles(createStyles);
  return (
    <View style={styles.container}>
      {onBack ? <BackButton onBack={onBack} /> : null}
      <View style={styles.titles}>
        <Text variant="title" style={styles.title} numberOfLines={2}>
          {title}
        </Text>
        {subtitle ? (
          <Text variant="caption" numberOfLines={2}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      {right ? <View style={styles.right}>{right}</View> : null}
    </View>
  );
}

const createStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    container: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md,
      paddingVertical: spacing.md,
    },
    backButton: {
      width: 44,
      height: 44,
      borderRadius: 22,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.card,
      borderWidth: 1,
      borderColor: colors.border,
    },
    titles: {
      flex: 1,
      flexShrink: 1,
      minWidth: 0,
      gap: 2,
    },
    title: {
      fontSize: 26,
      lineHeight: 30,
      letterSpacing: -0.6,
    },
    right: {
      flexDirection: 'row',
      alignItems: 'center',
      flexShrink: 1,
    },
  });

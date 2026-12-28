import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, View } from 'react-native';

import { Text } from '@teacher/components/ui';
import { useT } from '@teacher/i18n';
import { PressableScale } from '@teacher/motion/pressable-scale';
import { fonts, radius, spacing, useStyles, useTheme, type Theme } from '@teacher/theme';

export type AttendanceFiltersProps = {
  classLabel: string | null;
  canPickClass?: boolean;
  onOpenClass: () => void;
  dateLabel: string;
  onPrevDay: () => void;
  onNextDay: () => void;
  nextDisabled: boolean;
};

/** One compact row: the class chip (opens a picker) and the day with previous and next arrows. */
export function AttendanceFilters({ classLabel, canPickClass = true, onOpenClass, dateLabel, onPrevDay, onNextDay, nextDisabled }: AttendanceFiltersProps) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  return (
    <View style={styles.row}>
      <PressableScale
        onPress={canPickClass ? onOpenClass : undefined}
        disabled={!canPickClass}
        accessibilityRole={canPickClass ? 'button' : undefined}
        accessibilityLabel={t('attendance.classChipA11y', { class: classLabel ?? t('attendance.chooseClass') })}
        style={styles.classChip}
      >
        <Ionicons name="people" size={16} color={colors.accentInk} />
        <Text numberOfLines={1} style={styles.classText}>
          {classLabel ?? t('attendance.chooseClass')}
        </Text>
        {canPickClass ? <Ionicons name="chevron-down" size={16} color={colors.accentInk} /> : null}
      </PressableScale>

      <View style={styles.dateGroup}>
        <PressableScale onPress={onPrevDay} hitSlop={6} accessibilityRole="button" accessibilityLabel={t('attendance.prevDay')} style={styles.arrow}>
          <Ionicons name="chevron-back" size={20} color={colors.ink} />
        </PressableScale>
        <Text tabular numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85} style={styles.dateText}>
          {dateLabel}
        </Text>
        <PressableScale
          onPress={onNextDay}
          disabled={nextDisabled}
          hitSlop={6}
          accessibilityRole="button"
          accessibilityLabel={t('attendance.nextDay')}
          accessibilityState={{ disabled: nextDisabled }}
          style={styles.arrow}
        >
          <Ionicons name="chevron-forward" size={20} color={colors.ink} />
        </PressableScale>
      </View>
    </View>
  );
}

const createStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
    classChip: {
      flexShrink: 1,
      maxWidth: '42%',
      minHeight: 44,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      paddingHorizontal: spacing.md,
      borderRadius: radius.full,
      backgroundColor: colors.accentTint,
    },
    classText: { ...fonts.semibold, flexShrink: 1, fontSize: 15, color: colors.accentInk },
    dateGroup: {
      flex: 1,
      minHeight: 44,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      borderRadius: radius.full,
      backgroundColor: colors.card,
      borderWidth: 1,
      borderColor: colors.border,
    },
    arrow: { width: 34, height: 44, alignItems: 'center', justifyContent: 'center' },
    dateText: { ...fonts.semibold, flex: 1, fontSize: 14, textAlign: 'center' },
  });

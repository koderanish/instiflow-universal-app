import { memo, useEffect, useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { interpolateColor, useAnimatedStyle, useSharedValue, withSequence, withSpring, withTiming } from 'react-native-reanimated';

import type { AttendanceStatus } from '@teacher/api/services/attendance.service';
import { Text } from '@teacher/components/ui';
import { onColour } from '@teacher/branding/rules';
import { useT, type TKey } from '@teacher/i18n';
import { PressableScale } from '@teacher/motion/pressable-scale';
import { Reveal } from '@teacher/motion/reveal';
import { SPRING_SNAPPY } from '@teacher/motion/tokens';
import { fonts, radius, spacing, useTheme } from '@teacher/theme';
import { statusIndex } from './status';

const LABEL_KEYS: Record<AttendanceStatus, TKey> = {
  present: 'attendance.present',
  absent: 'attendance.absent',
  late: 'attendance.late',
};

export type AttendanceRowProps = {
  id: number;
  index: number;
  name: string;
  admissionNo: string | null;
  status: AttendanceStatus;
  onToggle: (id: number) => void;
};

/**
 * One student. A single tap steps the status (Present, Absent, Late). The row colour and the status
 * pill cross-fade on the UI thread, and the pill pops, so the change is easy to see from arm's length.
 */
function AttendanceRowBase({ id, index, name, admissionNo, status, onToggle }: AttendanceRowProps) {
  const t = useT();
  const { colors } = useTheme();
  const target = statusIndex(status);
  const progress = useSharedValue(target);
  const pop = useSharedValue(1);
  const previous = useRef(target);

  useEffect(() => {
    progress.set(withTiming(target, { duration: 220 }));
    if (previous.current !== target) {
      previous.current = target;
      pop.set(withSequence(withTiming(1.12, { duration: 80 }), withSpring(1, SPRING_SNAPPY)));
    }
  }, [target, progress, pop]);

  const { card, border, badBg, badFg, warnBg, warnFg, goodBg, goodFg } = colors;
  const onBad = onColour(badFg);
  const onWarn = onColour(warnFg);
  const rowStyle = useAnimatedStyle(() => ({
    backgroundColor: interpolateColor(progress.get(), [0, 1, 2], [card, badBg, warnBg]),
    borderColor: interpolateColor(progress.get(), [0, 1, 2], [border, badFg, warnFg]),
  }));
  const pillStyle = useAnimatedStyle(() => ({
    backgroundColor: interpolateColor(progress.get(), [0, 1, 2], [goodBg, badFg, warnFg]),
    transform: [{ scale: pop.get() }],
  }));
  const pillText = useAnimatedStyle(() => ({
    color: interpolateColor(progress.get(), [0, 1, 2], [goodFg, onBad, onWarn]),
  }));

  const label = t(LABEL_KEYS[status]);

  return (
    <Reveal index={index}>
      <PressableScale
        onPress={() => onToggle(id)}
        scaleTo={0.97}
        accessibilityRole="button"
        accessibilityLabel={t('attendance.rowA11y', { name, status: label })}
        accessibilityHint={t('attendance.rowHint')}
      >
        <Animated.View style={[styles.row, rowStyle]}>
          <View style={styles.texts}>
            <Text variant="label" numberOfLines={1} style={styles.name}>
              {name}
            </Text>
            {admissionNo ? <Text variant="caption">{admissionNo}</Text> : null}
          </View>
          <Animated.View style={[styles.pill, pillStyle]}>
            <Animated.Text style={[styles.pillText, pillText]}>{label}</Animated.Text>
          </Animated.View>
        </Animated.View>
      </PressableScale>
    </Reveal>
  );
}

export const AttendanceRow = memo(AttendanceRowBase);

const styles = StyleSheet.create({
  row: {
    minHeight: 64,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.sm,
    paddingLeft: spacing.md,
    paddingRight: spacing.md,
    borderRadius: radius.lg,
    borderWidth: 1.5,
  },
  texts: { flex: 1, gap: 2 },
  name: { fontSize: 16 },
  pill: { minWidth: 92, alignItems: 'center', paddingHorizontal: spacing.md, paddingVertical: spacing.sm, borderRadius: radius.full },
  pillText: { ...fonts.bold, fontSize: 14 },
});

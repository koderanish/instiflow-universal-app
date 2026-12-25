import { Ionicons } from '@expo/vector-icons';
import { Fragment } from 'react';
import { StyleSheet, View } from 'react-native';

import { IconTile, type IconName } from '@teacher/components/icon-tile';
import { Text } from '@teacher/components/ui/text';
import { classLabel, displayTime, roomLabel, type DayPeriod, type PeriodState } from '@teacher/features/today/plan';
import { useT, type TKey } from '@teacher/i18n';
import { PressableScale } from '@teacher/motion/pressable-scale';
import { Reveal } from '@teacher/motion/reveal';
import { fonts, radius, spacing, useStyles, useTheme, type Theme } from '@teacher/theme';
import { CountText } from './count-text';

/** Title on the left, a small count or link on the right. */
export function SectionHeader({ title, countText, actionLabel, onAction }: { title: string; countText?: string; actionLabel?: string; onAction?: () => void }) {
  const styles = useStyles(createStyles);
  return (
    <View style={styles.sectionHeader}>
      <Text variant="title" accessibilityRole="header" style={styles.sectionTitle}>
        {title}
      </Text>
      {countText ? <CountText text={countText} /> : null}
      {actionLabel && onAction ? (
        <PressableScale accessibilityRole="link" haptic={false} hitSlop={12} onPress={onAction}>
          <Text variant="label" color="primaryColor">
            {actionLabel}
          </Text>
        </PressableScale>
      ) : null}
    </View>
  );
}

export interface TimelineEntry {
  period: DayPeriod;
  state: PeriodState;
  /** Attendance already saved for this class today. */
  taken?: boolean;
}

/** Today's classes: a time on the left, the class on the right. The running class is tinted; finished ones fade back. */
export function ClassTimeline({ entries, onOpen }: { entries: readonly TimelineEntry[]; onOpen: (period: DayPeriod) => void }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  return (
    <View style={styles.card}>
      {entries.map(({ period, state, taken }, index) => {
        const current = state === 'current';
        const done = state === 'done';
        return (
          <Fragment key={period.id}>
            {index > 0 ? <View style={styles.divider} /> : null}
            <Reveal index={index}>
              <PressableScale
                accessibilityRole="button"
                accessibilityLabel={[displayTime(period.startTime), classLabel(period.slot), current ? t('dashboard.upNext.now') : null, taken === true ? t('dashboard.attendanceDone') : done ? t('dashboard.timeline.done') : null].filter(Boolean).join(', ')}
                scaleTo={0.985}
                onPress={() => onOpen(period)}
                style={[styles.timelineRow, current && styles.timelineRowCurrent, done && styles.timelineRowDone]}
              >
                <Text tabular style={[styles.time, current && styles.timeCurrent]}>
                  {displayTime(period.startTime)}
                </Text>
                <View style={styles.timelineText}>
                  <Text variant="label" style={styles.timelineClass} numberOfLines={1}>
                    {classLabel(period.slot)}
                  </Text>
                  <Text variant="caption" numberOfLines={1}>
                    {[period.slot.subject, roomLabel(period.slot.room)].filter(Boolean).join(' · ')}
                  </Text>
                </View>
                {current ? (
                  <View style={styles.nowGroup}>
                    {taken === true ? (
                      <Ionicons name="checkmark-circle" size={18} color={colors.goodFg} accessibilityElementsHidden importantForAccessibility="no" />
                    ) : null}
                    <View style={styles.nowChip}>
                      <Text style={styles.nowChipText}>{t('dashboard.upNext.now')}</Text>
                    </View>
                  </View>
                ) : taken === true ? (
                  <Ionicons name="checkmark-circle" size={18} color={colors.goodFg} accessibilityElementsHidden importantForAccessibility="no" />
                ) : done ? (
                  <Ionicons name="checkmark-circle" size={18} color={colors.faint} accessibilityElementsHidden importantForAccessibility="no" />
                ) : (
                  <Ionicons name="chevron-forward" size={16} color={colors.faint} />
                )}
              </PressableScale>
            </Reveal>
          </Fragment>
        );
      })}
    </View>
  );
}

export interface QuickAction {
  key: string;
  label: TKey;
  icon: IconName;
  onPress: () => void;
}

/** One row of four. */
export function QuickActions({ actions }: { actions: readonly QuickAction[] }) {
  const t = useT();
  const styles = useStyles(createStyles);
  return (
    <View style={styles.actions}>
      {actions.map((action) => (
        <PressableScale key={action.key} accessibilityRole="button" onPress={action.onPress} style={styles.action}>
          <IconTile icon={action.icon} size={52} />
          <Text variant="caption" numberOfLines={1} style={styles.actionLabel}>
            {t(action.label)}
          </Text>
        </PressableScale>
      ))}
    </View>
  );
}

const createStyles = ({ colors, shadow }: Theme) =>
  StyleSheet.create({
    sectionHeader: { flexDirection: 'row', alignItems: 'baseline', gap: spacing.md, marginBottom: spacing.md },
    sectionTitle: { flex: 1, fontSize: 20 },
    card: { backgroundColor: colors.card, borderRadius: radius.card, overflow: 'hidden', ...shadow.card },
    divider: { height: StyleSheet.hairlineWidth, backgroundColor: colors.border, marginHorizontal: spacing.lg },
    timelineRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg, paddingHorizontal: spacing.lg, paddingVertical: spacing.md, minHeight: 60 },
    timelineRowCurrent: { backgroundColor: colors.accentTint },
    timelineRowDone: { opacity: 0.55 },
    time: { ...fonts.semibold, width: 48, fontSize: 14, color: colors.muted },
    timeCurrent: { color: colors.accentInk },
    timelineText: { flex: 1, gap: 2 },
    timelineClass: { fontSize: 15 },
    nowGroup: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
    nowChip: { backgroundColor: colors.accent, borderRadius: radius.full, paddingHorizontal: spacing.md, paddingVertical: 3 },
    nowChipText: { ...fonts.semibold, fontSize: 12, color: colors.onAccent },
    actions: { flexDirection: 'row', justifyContent: 'space-between' },
    action: { flex: 1, alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.xs },
    actionLabel: { ...fonts.medium, textAlign: 'center' },
  });

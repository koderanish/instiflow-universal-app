import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { AttendanceStatus } from '@teacher/api/services/attendance.service';
import { Button, Text } from '@teacher/components/ui';
import { useT, type TKey } from '@teacher/i18n';
import { CountPop } from '@teacher/motion/count-pop';
import { SlideUpBar } from '@teacher/motion/slide-up-bar';
import { fonts, spacing, useStyles, useThemed, type Theme } from '@teacher/theme';
import type { StatusCounts } from './status';

const COUNT_KEYS: Record<AttendanceStatus, TKey> = {
  present: 'attendance.count.present',
  absent: 'attendance.count.absent',
  late: 'attendance.count.late',
};
const ORDER: readonly AttendanceStatus[] = ['present', 'absent', 'late'];

const createTones = ({ colors }: Theme): Record<AttendanceStatus, string> => ({
  present: colors.goodFg,
  absent: colors.badFg,
  late: colors.warnFg,
});

export type SummaryBarProps = {
  counts: StatusCounts;
  /** True when the server already has this class and day. */
  isSaved: boolean;
  /** `HH:MM` of the last save, when the server says so. */
  savedTime: string | null;
  /** True when what is on screen differs from what was saved. */
  dirty: boolean;
  saving: boolean;
  error: string | null;
  onSave: () => void;
};

/** Sticky bar: live counts (they pop when they change), then one big Save button. */
export function SummaryBar({ counts, isSaved, savedTime, dirty, saving, error, onSave }: SummaryBarProps) {
  const t = useT();
  const styles = useStyles(createStyles);
  const tones = useThemed(createTones);
  const insets = useSafeAreaInsets();
  const label = saving ? t('attendance.saving') : error ? t('common.tryAgain') : !isSaved ? t('attendance.save') : dirty ? t('attendance.update') : t('attendance.saved');

  return (
    <SlideUpBar style={[styles.bar, { paddingBottom: Math.max(insets.bottom, spacing.md) }]}>
      {error ? (
        <Text accessibilityRole="alert" variant="caption" color="danger" style={styles.center}>
          {error}
        </Text>
      ) : isSaved ? (
        <Text variant="caption" style={styles.center}>
          {savedTime ? t('attendance.savedAt', { time: savedTime }) : t('attendance.saved')}
        </Text>
      ) : null}
      <View style={styles.summary} accessibilityLiveRegion="polite">
        {ORDER.map((status, i) => (
          <View key={status} style={styles.stat}>
            {i > 0 ? <Text style={styles.dot}>·</Text> : null}
            <CountPop value={counts[status]} style={[styles.count, { color: tones[status] }]} />
            <Text style={styles.statLabel}>{t(COUNT_KEYS[status])}</Text>
          </View>
        ))}
      </View>
      <Button label={label} icon="checkmark" loading={saving} disabled={saving || (isSaved && !dirty)} onPress={onSave} fullWidth />
    </SlideUpBar>
  );
}

const createStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    bar: {
      paddingHorizontal: spacing.xl,
      paddingTop: spacing.md,
      gap: spacing.sm,
      backgroundColor: colors.card,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: colors.border,
    },
    center: { textAlign: 'center' },
    summary: { flexDirection: 'row', justifyContent: 'center', flexWrap: 'wrap' },
    stat: { flexDirection: 'row', alignItems: 'baseline', gap: 4 },
    count: { ...fonts.bold, fontSize: 22 },
    statLabel: { ...fonts.medium, fontSize: 14, color: colors.muted },
    dot: { ...fonts.bold, fontSize: 18, color: colors.faint, marginHorizontal: spacing.sm },
  });

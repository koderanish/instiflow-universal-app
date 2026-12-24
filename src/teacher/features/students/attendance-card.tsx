import { StyleSheet, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';

import { Card, Skeleton, Text } from '@teacher/components/ui';
import { dayTone, formatPercent, lastDays, percentTone, type DayStatus } from '@teacher/features/attendance/student-summary';
import { ATTENDANCE_SUMMARY_DAYS, useStudentAttendanceSummary } from '@teacher/features/remarks/hooks';
import { formatRemarkDate } from '@teacher/features/remarks/model';
import { useLocale, useT } from '@teacher/i18n';
import { monthShort } from '@teacher/i18n/names';
import { fonts, spacing, useStyles, useTheme, type Theme } from '@teacher/theme';

const RING_SIZE = 96;
const RING_STROKE = 10;
const DOT_COUNT = 10;

type Tone = 'success' | 'warning' | 'danger' | 'neutral';

/** Attendance for the last 90 days: a percentage ring, present / late / absent counts and the last 10 days as dots. */
export function StudentAttendanceCard({ studentId }: { studentId: number }) {
  const t = useT();
  const locale = useLocale();
  const styles = useStyles(createStyles);
  const query = useStudentAttendanceSummary(studentId);
  const summary = query.data;

  return (
    <Card>
      <View style={styles.header}>
        <Text variant="title" style={styles.title}>
          {t('attsummary.title')}
        </Text>
        <Text variant="caption">{t('attsummary.subtitle', { days: ATTENDANCE_SUMMARY_DAYS })}</Text>
      </View>

      {query.isPending ? (
        <View style={styles.skeleton}>
          <Skeleton width={RING_SIZE} height={RING_SIZE} rounded />
          <View style={styles.skeletonLines}>
            <Skeleton width="70%" height={14} />
            <Skeleton width="50%" height={14} />
          </View>
        </View>
      ) : !summary ? (
        <Text variant="caption">{t('attsummary.loadFailed')}</Text>
      ) : summary.total === 0 ? (
        <Text variant="caption">{t('attsummary.none')}</Text>
      ) : (
        <>
          <View style={styles.top}>
            <Ring percent={summary.percent} label={t('attsummary.ring', { percent: formatPercent(summary.percent) })} />
            <View style={styles.stats}>
              <Stat label={t('attsummary.present')} value={summary.present} tone="success" />
              <Stat label={t('attsummary.late')} value={summary.late} tone="warning" />
              <Stat label={t('attsummary.absent')} value={summary.absent} tone="danger" />
            </View>
          </View>
          {summary.recent.length > 0 ? (
            <View style={styles.recent}>
              <Text variant="caption">{t('attsummary.recent')}</Text>
              <View style={styles.dots}>
                {lastDays(summary.recent, DOT_COUNT).map((day) => (
                  <Dot
                    key={day.date}
                    status={day.status}
                    label={t('attsummary.day', { date: formatRemarkDate(day.date, (m) => monthShort(locale, m)), status: t(`attsummary.${day.status}`) })}
                  />
                ))}
              </View>
            </View>
          ) : null}
        </>
      )}
    </Card>
  );
}

const useToneColor = (): ((tone: Tone) => string) => {
  const { colors } = useTheme();
  return (tone) => (tone === 'success' ? colors.goodDot : tone === 'warning' ? colors.warnFg : tone === 'danger' ? colors.badFg : colors.faint);
};

function Ring({ percent, label }: { percent: number | null; label: string }) {
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const toneColor = useToneColor();
  const radiusPx = (RING_SIZE - RING_STROKE) / 2;
  const circumference = 2 * Math.PI * radiusPx;
  const filled = ((percent ?? 0) / 100) * circumference;

  return (
    <View accessible accessibilityRole="image" accessibilityLabel={label} style={styles.ring}>
      <Svg width={RING_SIZE} height={RING_SIZE} style={styles.ringSvg}>
        <Circle cx={RING_SIZE / 2} cy={RING_SIZE / 2} r={radiusPx} stroke={colors.divider} strokeWidth={RING_STROKE} fill="none" />
        <Circle
          cx={RING_SIZE / 2}
          cy={RING_SIZE / 2}
          r={radiusPx}
          stroke={toneColor(percentTone(percent))}
          strokeWidth={RING_STROKE}
          strokeLinecap="round"
          strokeDasharray={`${filled} ${circumference}`}
          fill="none"
        />
      </Svg>
      <Text tabular style={styles.ringText}>
        {formatPercent(percent)}
      </Text>
    </View>
  );
}

function Stat({ label, value, tone }: { label: string; value: number; tone: Tone }) {
  const styles = useStyles(createStyles);
  const toneColor = useToneColor();
  return (
    <View style={styles.stat}>
      <View style={[styles.statDot, { backgroundColor: toneColor(tone) }]} />
      <Text variant="caption" style={styles.statLabel}>
        {label}
      </Text>
      <Text variant="label" tabular>
        {value}
      </Text>
    </View>
  );
}

function Dot({ status, label }: { status: DayStatus; label: string }) {
  const styles = useStyles(createStyles);
  const toneColor = useToneColor();
  return <View accessible accessibilityLabel={label} style={[styles.dot, { backgroundColor: toneColor(dayTone(status)) }]} />;
}

const createStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    header: { gap: 2, marginBottom: spacing.lg },
    title: { fontSize: 18 },
    skeleton: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg },
    skeletonLines: { flex: 1, gap: spacing.md },
    top: { flexDirection: 'row', alignItems: 'center', gap: spacing.xl },
    ring: { width: RING_SIZE, height: RING_SIZE, alignItems: 'center', justifyContent: 'center' },
    ringSvg: { position: 'absolute', transform: [{ rotate: '-90deg' }] },
    ringText: { ...fonts.bold, fontSize: 22, color: colors.ink },
    stats: { flex: 1, gap: spacing.sm },
    stat: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
    statDot: { width: 8, height: 8, borderRadius: 4 },
    statLabel: { flex: 1 },
    recent: { gap: spacing.sm, marginTop: spacing.lg },
    dots: { flexDirection: 'row', gap: spacing.sm },
    dot: { width: 14, height: 14, borderRadius: 7 },
  });

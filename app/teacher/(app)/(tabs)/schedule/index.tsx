import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import type { TimetablePeriod, TimetableSlot } from '@teacher/api/services/timetable.service';
import { CollapsingScreen } from '@teacher/components/collapsing-screen';
import { BackButton } from '@teacher/components/ui/app-header';
import { ErrorState } from '@teacher/components/ui/error-state';
import { Skeleton } from '@teacher/components/ui/skeleton';
import { Text } from '@teacher/components/ui/text';
import { canUseTeacherFeature } from '@teacher/access';
import { usePeriods, useTimetable } from '@teacher/features/schedule/hooks';
import { useClasses } from '@teacher/features/dashboard/hooks';
import { assignedTargets } from '@teacher/features/classes/roles';
import { canonicalDaySlots, displayTime, parseMinutes } from '@teacher/features/today/plan';
import { useAuthStore } from '@teacher/stores/auth-store';
import { useNow } from '@teacher/features/today/use-now';
import { monthName, useLocale, useT, weekdayName, weekdayShort } from '@teacher/i18n';
import { PressableScale } from '@teacher/motion/pressable-scale';
import { Reveal } from '@teacher/motion/reveal';
import { fonts, radius, spacing, useStyles, useTheme, type Theme } from '@teacher/theme';
import { nowIST } from '@teacher/utils/date-ist';

type Row =
  | { kind: 'class'; key: string; slot: TimetableSlot; period: TimetablePeriod; index: number }
  | { kind: 'break'; key: string; period: TimetablePeriod }
  | { kind: 'free'; key: string; period: TimetablePeriod };

const DAY_KEYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'] as const;

/** Monday-first position of a weekday -> Sunday-first index used by the i18n weekday names. */
const sundayIndex = (mondayIndex: number): number => (mondayIndex + 1) % 7;

function currentWeekDays(istWallClock: Date): { day: string; dayIndex: number; date: number }[] {
  const monday = new Date(istWallClock);
  const dow = istWallClock.getDay(); // 0 Sun..6 Sat
  const diff = dow === 0 ? -6 : 1 - dow;
  monday.setDate(istWallClock.getDate() + diff);
  return DAY_KEYS.map((day, i) => {
    const d = new Date(monday);
    d.setDate(monday.getDate() + i);
    return { day, dayIndex: i, date: d.getDate() };
  });
}

function weekOfMonth(date: Date): number {
  return Math.ceil(date.getDate() / 7);
}

/** Schedule: real /api/timetable data on the themed large-title screen. */
export default function ScheduleScreen() {
  const router = useRouter();
  const t = useT();
  const locale = useLocale();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const user = useAuthStore((state) => state.user);
  const canOpenDiary = canUseTeacherFeature(user, 'diary');
  const timetableQuery = useTimetable();
  const periodsQuery = usePeriods();
  const classesQuery = useClasses();
  const myTargets = useMemo(() => assignedTargets(classesQuery.data ?? []), [classesQuery.data]);
  const nowRaw = useNow();
  const ist = useMemo(() => nowIST(nowRaw), [nowRaw]);
  const now = useMemo(() => new Date(ist.year, ist.month - 1, ist.day, ist.hour, ist.minute), [ist]);
  const todayName = DAY_KEYS[(ist.weekday + 6) % 7] ?? 'Monday';
  const [selectedDay, setSelectedDay] = useState<string>(todayName);
  const weekDays = useMemo(() => currentWeekDays(now), [now]);

  const rows = useMemo<Row[]>(() => {
    // Same canonical slot pick as Today/Diary: scope before dedupe, one
    // deterministic winner per period, periods in time order.
    const periods = [...(periodsQuery.data ?? [])].sort(
      (a, b) => (parseMinutes(a.startTime) ?? Number.MAX_SAFE_INTEGER) - (parseMinutes(b.startTime) ?? Number.MAX_SAFE_INTEGER),
    );
    const byPeriod = canonicalDaySlots(
      timetableQuery.data ?? [],
      selectedDay,
      classesQuery.data === undefined ? undefined : myTargets,
    );
    const out: Row[] = [];
    let classIndex = 0;
    for (const period of periods) {
      const periodKey = String(period.id);
      if (period.isBreak) {
        out.push({ kind: 'break', key: periodKey, period });
        continue;
      }
      const slot = byPeriod.get(periodKey);
      if (slot) {
        classIndex += 1;
        out.push({ kind: 'class', key: periodKey, slot, period, index: classIndex });
      } else {
        out.push({ kind: 'free', key: periodKey, period });
      }
    }
    return out;
  }, [periodsQuery.data, timetableQuery.data, selectedDay, classesQuery.data, myTargets]);

  const loading = timetableQuery.isPending || periodsQuery.isPending || classesQuery.isPending;
  const failed =
    (timetableQuery.isError && timetableQuery.data === undefined) ||
    (periodsQuery.isError && periodsQuery.data === undefined) ||
    (classesQuery.isError && classesQuery.data === undefined);
  const [refreshing, setRefreshing] = useState(false);
  const refresh = async () => {
    setRefreshing(true);
    try {
      await Promise.allSettled([timetableQuery.refetch(), periodsQuery.refetch(), classesQuery.refetch()]);
    } finally {
      setRefreshing(false);
    }
  };

  return (
    <CollapsingScreen
      title={t('schedule.title')}
      subtitle={`${monthName(locale, now.getMonth() + 1)} ${now.getFullYear()}`}
      leading={<BackButton onBack={() => (router.canGoBack() ? router.back() : router.replace('/teacher/(app)/(tabs)'))} />}
      trailing={
        <View style={styles.weekChip}>
          <Text style={styles.weekChipText}>{t('schedule.week', { week: weekOfMonth(now) })}</Text>
        </View>
      }
      refreshing={refreshing}
      onRefresh={() => void refresh()}
    >
      <Reveal index={0} style={styles.weekStrip}>
        {weekDays.map(({ day, dayIndex, date }) => {
          const isActive = selectedDay === day;
          const isToday = day === todayName;
          return (
            <PressableScale
              key={day}
              onPress={() => setSelectedDay(day)}
              scaleTo={0.96}
              style={[styles.dayCell, isActive && styles.dayCellActive]}
              accessibilityRole="button"
              accessibilityLabel={t('schedule.selectDay', { day: weekdayName(locale, sundayIndex(dayIndex)) })}
              accessibilityState={{ selected: isActive }}
            >
              <Text style={[styles.dayLabel, isActive && styles.dayLabelActive]}>{weekdayShort(locale, sundayIndex(dayIndex))}</Text>
              <Text tabular style={[styles.dayDate, isActive && styles.dayDateActive]}>
                {date}
              </Text>
              <View style={[styles.todayDot, !isToday && styles.todayDotHidden, isActive && styles.todayDotActive]} />
            </PressableScale>
          );
        })}
      </Reveal>

      {loading ? (
        <View style={styles.list}>
          <View style={styles.periodCard}>
            <Skeleton width={40} height={40} />
            <View style={styles.periodInfo}>
              <Skeleton width={130} height={12} />
              <Skeleton width={90} height={10} />
            </View>
          </View>
          <Text variant="caption" style={styles.centered}>
            {t('schedule.loading')}
          </Text>
        </View>
      ) : failed ? (
        <ErrorState error={timetableQuery.error ?? periodsQuery.error ?? classesQuery.error} onRetry={() => void refresh()} />
      ) : rows.length === 0 ? (
        <Reveal index={1} style={styles.emptyCard}>
          <View style={styles.emptyIcon}>
            <Ionicons name="calendar-outline" size={24} color={colors.accentInk} />
          </View>
          <Text variant="title" style={styles.centered}>
            {t('schedule.empty.title')}
          </Text>
          <Text variant="caption" style={styles.centered}>
            {t('schedule.empty.message')}
          </Text>
        </Reveal>
      ) : (
        <View style={styles.list}>
          {rows.map((row, i) => {
            if (row.kind === 'break' || row.kind === 'free') {
              return (
                <Reveal key={row.key} index={i + 1}>
                  <View style={styles.breakRow}>
                    <View style={styles.breakLeft}>
                      <Ionicons name="cafe" size={15} color={colors.faint} />
                      <Text variant="label" color="secondary">
                        {row.kind === 'break' ? row.period.name : t('schedule.freePeriod')}
                      </Text>
                    </View>
                    <Text variant="caption" tabular>
                      {displayTime(row.period.startTime)} - {displayTime(row.period.endTime)}
                    </Text>
                  </View>
                </Reveal>
              );
            }
            const slot = row.slot;
            const classTag = [slot.classLevel, slot.section].filter(Boolean).join(' · ');
            const periodLabel = row.period.name.replace(/^Period\s*/i, 'P');
            return (
              <Reveal key={row.key} index={i + 1}>
                <PressableScale
                  style={styles.periodCard}
                  scaleTo={0.985}
                  onPress={canOpenDiary ? () => router.push('/teacher/(app)/class-log') : undefined}
                  accessibilityRole={canOpenDiary ? 'button' : undefined}
                >
                  <View style={styles.periodBadge}>
                    <Text style={styles.periodBadgeText}>{periodLabel}</Text>
                  </View>
                  <View style={styles.periodInfo}>
                    <View style={styles.periodTitleRow}>
                      <Text variant="label" numberOfLines={1} style={styles.periodTitle}>
                        {slot.subject ?? '—'}
                      </Text>
                      {classTag ? (
                        <View style={styles.classTag}>
                          <Text style={styles.classTagText}>{classTag}</Text>
                        </View>
                      ) : null}
                    </View>
                    <View style={styles.periodMetaRow}>
                      <View style={styles.metaItem}>
                        <Ionicons name="time" size={12} color={colors.faint} />
                        <Text variant="caption" tabular>
                          {displayTime(row.period.startTime)} - {displayTime(row.period.endTime)}
                        </Text>
                      </View>
                      {slot.room ? (
                        <View style={styles.metaItem}>
                          <Ionicons name="location" size={12} color={colors.faint} />
                          <Text variant="caption">{slot.room}</Text>
                        </View>
                      ) : null}
                    </View>
                  </View>
                  {canOpenDiary ? (
                    <Ionicons name="chevron-forward" size={18} color={colors.faint} />
                  ) : null}
                </PressableScale>
              </Reveal>
            );
          })}
        </View>
      )}
    </CollapsingScreen>
  );
}

const createStyles = ({ colors, shadow }: Theme) =>
  StyleSheet.create({
    weekChip: { backgroundColor: colors.accentTint, paddingHorizontal: spacing.md, paddingVertical: 6, borderRadius: radius.full },
    weekChipText: { ...fonts.semibold, fontSize: 12, color: colors.accentInk },
    weekStrip: { flexDirection: 'row', gap: 5, backgroundColor: colors.divider, borderRadius: radius.card, padding: 4 },
    dayCell: { flex: 1, alignItems: 'center', paddingVertical: 9, borderRadius: radius.chip },
    dayCellActive: { backgroundColor: colors.accent },
    dayLabel: { ...fonts.semibold, fontSize: 11, color: colors.muted },
    dayLabelActive: { color: colors.onAccent },
    dayDate: { ...fonts.bold, fontSize: 15, color: colors.ink, marginTop: 2 },
    dayDateActive: { color: colors.onAccent },
    todayDot: { width: 4, height: 4, borderRadius: 2, backgroundColor: colors.accent, marginTop: 4 },
    todayDotHidden: { opacity: 0 },
    todayDotActive: { backgroundColor: colors.onAccent },
    list: { gap: spacing.sm },
    periodCard: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md,
      padding: spacing.lg,
      backgroundColor: colors.card,
      borderRadius: radius.card,
      ...shadow.card,
    },
    periodBadge: { width: 40, height: 40, borderRadius: 13, backgroundColor: colors.accentTint, alignItems: 'center', justifyContent: 'center' },
    periodBadgeText: { ...fonts.bold, fontSize: 13, color: colors.accentInk },
    periodInfo: { flex: 1, gap: 3 },
    periodTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    periodTitle: { flexShrink: 1 },
    classTag: { backgroundColor: colors.accentTint, paddingHorizontal: 7, paddingVertical: 2, borderRadius: 6 },
    classTagText: { ...fonts.bold, fontSize: 11, color: colors.accentInk },
    periodMetaRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
    metaItem: { flexDirection: 'row', alignItems: 'center', gap: 4 },
    breakRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: spacing.lg,
      paddingVertical: spacing.md,
      backgroundColor: colors.divider,
      borderRadius: radius.chip,
    },
    breakLeft: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
    centered: { textAlign: 'center' },
    emptyCard: {
      alignItems: 'center',
      gap: spacing.sm,
      padding: spacing.xxl,
      backgroundColor: colors.card,
      borderRadius: radius.card,
      ...shadow.card,
    },
    emptyIcon: { width: 56, height: 56, borderRadius: 20, backgroundColor: colors.accentTint, alignItems: 'center', justifyContent: 'center' },
  });

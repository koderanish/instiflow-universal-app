import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useMemo, useRef, useState } from 'react';
import { FlatList, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { attendanceApi } from '@teacher/api/services';
import { queryKeys } from '@teacher/constants/query-keys';
import { BackButton, Card, EmptyState, ErrorState, Skeleton, Text } from '@teacher/components/ui';
import { AttendanceFilters } from '@teacher/features/attendance/attendance-filters';
import { AttendanceRow } from '@teacher/features/attendance/attendance-row';
import { ClassSheet, type ClassOption } from '@teacher/features/attendance/class-sheet';
import { useAttendanceDay } from '@teacher/features/attendance/hooks';
import { validDayParam } from '@teacher/features/attendance/history';
import { hasSeenLegend, markLegendSeen, recallClass, recallSection, rememberClass } from '@teacher/features/attendance/saved';
import {
  countStatuses,
  fromISODate,
  isFutureISODate,
  nextAttendanceStatus,
  rowsToSave,
  savedInfo,
  shiftISODate,
  statusesFromRecords,
  type StatusMap,
} from '@teacher/features/attendance/status';
import { SummaryBar } from '@teacher/features/attendance/summary-bar';
import { attendanceTargets, pickAttendanceTarget } from '@teacher/features/classes/roles';
import { useClasses } from '@teacher/features/dashboard/hooks';
import { SaveSuccess } from '@teacher/features/save-success';
import { useStudents } from '@teacher/features/students/hooks';
import { useLocale, useT, monthShort, weekdayShort, type Locale, type TFunction } from '@teacher/i18n';
import { errorHaptic } from '@teacher/motion/haptics';
import { PressableScale } from '@teacher/motion/pressable-scale';
import { Reveal } from '@teacher/motion/reveal';
import { fonts, radius, spacing, useStyles, useTheme, type Theme } from '@teacher/theme';
import { useAuthStore } from '@teacher/stores/auth-store';
import { todayIST } from '@teacher/utils/date-ist';
import { toUserFacingError } from '@teacher/utils/errors';

const ROW_GAP = spacing.sm;
const staticStyles = StyleSheet.create({ rowGap: { height: ROW_GAP } });
const RowGap = () => <View style={staticStyles.rowGap} />;

/** Attendance: everyone starts Present, tap a name to cycle Absent and Late, one Save. */
export default function AttendanceScreen() {
  const router = useRouter();
  const t = useT();
  const locale = useLocale();
  const styles = useStyles(createStyles);
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ classId?: string; sectionId?: string; date?: string }>();
  const classesQuery = useClasses();
  // Attendance belongs to the class teacher and is taken per section: only her own sections are ever offered.
  const targets = useMemo(() => attendanceTargets(classesQuery.data ?? []), [classesQuery.data]);

  const todayISO = useMemo(() => todayIST(), []);
  const [iso, setIso] = useState(() => {
    const fromLink = validDayParam(params.date);
    return fromLink && !isFutureISODate(fromLink, todayISO) ? fromLink : todayISO;
  });
  const linkedClassId = positiveInt(params.classId);
  const [picked, setPicked] = useState<{ classId: number | null; sectionId: number | null; strict: boolean }>(() =>
    linkedClassId !== null
      ? { classId: linkedClassId, sectionId: positiveInt(params.sectionId), strict: true }
      : { classId: recallClass(), sectionId: recallSection(), strict: false },
  );
  const [sheetOpen, setSheetOpen] = useState(false);

  const options = useMemo<ClassOption[]>(() => targets.map((tg) => ({ id: targetKey(tg), label: tg.label })), [targets]);
  const target = useMemo(() => pickAttendanceTarget(targets, picked, picked.strict), [targets, picked]);
  const classId = target?.classId ?? null;
  const sectionId = target?.sectionId ?? null;
  const classLabel = target?.label ?? null;

  const selectTarget = (key: number) => {
    const next = targets.find((tg) => targetKey(tg) === key);
    if (!next) return;
    setPicked({ classId: next.classId, sectionId: next.sectionId, strict: false });
    rememberClass(next.classId, next.sectionId);
    setSheetOpen(false);
  };

  const leave = useCallback(() => {
    if (router.canGoBack()) router.back();
    else router.replace('/teacher/(app)/(tabs)');
  }, [router]);

  return (
    <View style={styles.screen}>
      <View style={[styles.header, { paddingTop: insets.top + spacing.sm }]}>
        <BackButton onBack={leave} />
        <Text variant="title" style={styles.title} accessibilityRole="header">
          {t('attendance.title')}
        </Text>
      </View>
      <View style={styles.filters}>
        <AttendanceFilters
          classLabel={classLabel}
          onOpenClass={() => setSheetOpen(true)}
          dateLabel={dateLabel(iso, todayISO, locale, t)}
          onPrevDay={() => setIso((cur) => shiftISODate(cur, -1))}
          onNextDay={() => setIso((cur) => shiftISODate(cur, 1))}
          nextDisabled={isFutureISODate(shiftISODate(iso, 1), todayISO)}
        />
      </View>

      {classId === null ? (
        classesQuery.isPending ? (
          <View style={styles.skeletons}>
            <Skeleton height={64} />
            <Skeleton height={64} />
            <Skeleton height={64} />
          </View>
        ) : classesQuery.isError ? (
          <View style={styles.pad}>
            <Card>
              <ErrorState error={classesQuery.error} onRetry={() => void classesQuery.refetch()} />
            </Card>
          </View>
        ) : (
          <EmptyState icon="people-outline" title={t('attendance.classTeacherOnlyTitle')} message={t('attendance.classTeacherOnlyBody')} />
        )
      ) : (
        <RollCall
          key={`${classId}|${sectionId ?? 0}|${iso}`}
          classId={classId}
          sectionId={sectionId}
          classLabel={classLabel ?? ''}
          iso={iso}
          canPickClass={options.length > 1}
          onMarkAnother={() => setSheetOpen(true)}
          onDone={leave}
        />
      )}

      <ClassSheet visible={sheetOpen} options={options} selectedId={target ? targetKey(target) : null} onSelect={selectTarget} onClose={() => setSheetOpen(false)} />
    </View>
  );
}

function dateLabel(iso: string, todayISO: string, locale: Locale, t: TFunction): string {
  const d = fromISODate(iso);
  const text = `${weekdayShort(locale, d.getDay())} ${d.getDate()} ${monthShort(locale, d.getMonth() + 1)}`;
  return iso === todayISO ? `${t('attendance.today')}, ${text}` : text;
}

/** Sheet option id of a target: unique per class and section. */
const targetKey = (tg: { classId: number; sectionId: number | null }): number => tg.classId * 1_000_000 + (tg.sectionId ?? 0);

const positiveInt = (raw: string | undefined): number | null => {
  const n = Number(raw);
  return Number.isInteger(n) && n > 0 ? n : null;
};

type RollCallProps = {
  classId: number;
  sectionId: number | null;
  classLabel: string;
  iso: string;
  canPickClass: boolean;
  onMarkAnother: () => void;
  onDone: () => void;
};

/** The roster for one section (or class) and day. Remounted per class and day so marks never leak between them. */
function RollCall({ classId, sectionId, classLabel, iso, canPickClass, onMarkAnother, onDone }: RollCallProps) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const institutionId = useAuthStore((state) => state.user?.institution_id ?? null);

  const rosterQuery = useStudents({ classId, sectionId: sectionId ?? undefined });
  const roster = useMemo(() => rosterQuery.data ?? [], [rosterQuery.data]);
  const ids = useMemo(() => roster.map((s) => s.id), [roster]);

  const attendanceQuery = useAttendanceDay(classId, iso, sectionId);
  const queryClient = useQueryClient();
  const records = useMemo(() => attendanceQuery.data ?? [], [attendanceQuery.data]);
  const saved = useMemo(() => savedInfo(records), [records]);
  const serverStatuses = useMemo(() => statusesFromRecords(records), [records]);

  // What the teacher changed on this screen, on top of what the server already has.
  const [edits, setEdits] = useState<StatusMap>({});
  const statuses = useMemo<StatusMap>(() => ({ ...serverStatuses, ...edits }), [serverStatuses, edits]);
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [legendOpen, setLegendOpen] = useState(() => !hasSeenLegend());

  const counts = useMemo(() => countStatuses(ids, statuses), [ids, statuses]);
  const pending = useMemo(() => rowsToSave(ids, statuses, records), [ids, statuses, records]);
  const dirty = saved === null || pending.length > 0;

  const closeLegend = useCallback(() => {
    markLegendSeen();
    setLegendOpen(false);
  }, []);

  const toggle = useCallback(
    (id: number) => {
      setEdits((prev) => {
        const current = prev[id] ?? serverStatuses[id] ?? 'present';
        return { ...prev, [id]: nextAttendanceStatus(current) };
      });
      setError(null);
      closeLegend();
    },
    [closeLegend, serverStatuses],
  );

  const save = async () => {
    if (!institutionId || roster.length === 0 || savingRef.current || !attendanceQuery.isSuccess) return;
    savingRef.current = true;
    setSaving(true);
    setError(null);
    try {
      await attendanceApi.markBulk(pending.map((row) => ({ ...row, class_id: classId, attendance_date: iso })));
      // Re-read what the server now holds; Save stays busy until it is back, so a second tap cannot resend.
      const dayKey = queryKeys.attendance.day(classId, iso, sectionId);
      await queryClient.invalidateQueries({ queryKey: dayKey });
      await queryClient.invalidateQueries({ queryKey: queryKeys.attendance.taken(iso) });
      if (queryClient.getQueryState(dayKey)?.status === 'success') setEdits({});
      setDone(true);
    } catch (e) {
      // Phase 11: a subject teacher tapping save must learn the class-teacher
      // rule, not stare at a generic failure.
      setError(toUserFacingError(e, t).message);
      errorHaptic();
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  const anotherClass = canPickClass
    ? () => {
        setDone(false);
        onMarkAnother();
      }
    : undefined;

  return (
    <View style={styles.body}>
      {rosterQuery.isPending || attendanceQuery.isPending ? (
        <View style={styles.skeletons} accessibilityLabel={t('attendance.loadingRoster')}>
          {[0, 1, 2, 3, 4].map((n) => (
            <Skeleton key={n} height={64} />
          ))}
        </View>
      ) : rosterQuery.isError || attendanceQuery.isError ? (
        <View style={styles.pad}>
          <Card>
            <ErrorState
              error={rosterQuery.error ?? attendanceQuery.error}
              onRetry={() => {
                if (rosterQuery.isError) void rosterQuery.refetch();
                if (attendanceQuery.isError) void attendanceQuery.refetch();
              }}
            />
          </Card>
        </View>
      ) : roster.length === 0 ? (
        <EmptyState icon="people-outline" title={t('attendance.emptyTitle')} message={t('attendance.emptyBody')} />
      ) : (
        <>
          <FlatList
            data={roster}
            keyExtractor={(s) => String(s.id)}
            ItemSeparatorComponent={RowGap}
            contentContainerStyle={styles.listContent}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
            ListHeaderComponent={
              legendOpen ? (
                <Reveal index={0} style={styles.legendWrap}>
                  <View style={styles.legend}>
                    <Ionicons name="hand-left-outline" size={18} color={colors.accentInk} />
                    <Text variant="caption" style={styles.legendText}>
                      {t('attendance.legend')}
                    </Text>
                    <PressableScale onPress={closeLegend} hitSlop={10} accessibilityRole="button" accessibilityLabel={t('attendance.legendClose')} haptic={false}>
                      <Ionicons name="close" size={18} color={colors.muted} />
                    </PressableScale>
                  </View>
                </Reveal>
              ) : null
            }
            renderItem={({ item, index }) => (
              <AttendanceRow
                id={item.id}
                index={index}
                name={item.full_name}
                admissionNo={item.admission_no}
                status={statuses[item.id] ?? 'present'}
                onToggle={toggle}
              />
            )}
          />
          <SummaryBar counts={counts} isSaved={saved !== null} savedTime={saved?.time ?? null} dirty={dirty} saving={saving} error={error} onSave={() => void save()} />
        </>
      )}

      {done ? (
        <SaveSuccess
          title={t('attendance.doneTitle')}
          subtitle={t('attendance.doneBody', { class: classLabel, present: counts.present, absent: counts.absent, late: counts.late })}
          doneLabel={t('common.done')}
          onDone={onDone}
          secondaryLabel={anotherClass ? t('attendance.markAnother') : undefined}
          onSecondary={anotherClass}
          autoCloseMs={canPickClass ? undefined : 1200}
        />
      ) : null}
    </View>
  );
}

const createStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    screen: { flex: 1, backgroundColor: colors.bg },
    header: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingHorizontal: spacing.xl, paddingBottom: spacing.sm },
    title: { fontSize: 26, lineHeight: 30, letterSpacing: -0.6 },
    filters: { paddingHorizontal: spacing.xl, paddingBottom: spacing.md },
    body: { flex: 1 },
    pad: { paddingHorizontal: spacing.xl },
    skeletons: { gap: ROW_GAP, paddingHorizontal: spacing.xl },
    listContent: { paddingHorizontal: spacing.xl, paddingBottom: spacing.lg },
    legendWrap: { marginBottom: spacing.md },
    legend: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      padding: spacing.md,
      borderRadius: radius.lg,
      backgroundColor: colors.accentTint,
    },
    legendText: { ...fonts.medium, flex: 1, color: colors.accentInk },
  });

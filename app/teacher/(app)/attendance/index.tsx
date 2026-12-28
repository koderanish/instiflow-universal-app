import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { FlatList, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useSubmitLock } from '@shared/hooks/use-submit-lock';
import { attendanceApi } from '@teacher/api/services';
import { queryKeys } from '@teacher/constants/query-keys';
import { BackButton, Card, EmptyState, ErrorState, Skeleton, Text } from '@teacher/components/ui';
import { AttendanceFilters } from '@teacher/features/attendance/attendance-filters';
import { AttendanceRow } from '@teacher/features/attendance/attendance-row';
import { ClassSheet, type ClassOption } from '@teacher/features/attendance/class-sheet';
import { clearAttendanceDraft, loadAttendanceDraft, saveAttendanceDraft } from '@teacher/features/attendance/draft';
import { useAttendanceDay } from '@teacher/features/attendance/hooks';
import { queueOwnerOf, useAttendanceQueueStore } from '@teacher/features/attendance/offline-queue';
import { isConnectivityFailure, useConnectivityStore } from '@teacher/lib/connectivity';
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
import { useNow } from '@teacher/features/today/use-now';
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

  const now = useNow();
  const todayISO = useMemo(() => todayIST(now), [now]);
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
          canPickClass={options.length > 1}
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
  const user = useAuthStore((state) => state.user);
  const institutionId = user?.institution_id ?? null;
  const queueOwner = queueOwnerOf(user);

  const rosterQuery = useStudents({ classId, sectionId: sectionId ?? undefined, limit: 500 });
  const roster = useMemo(() => rosterQuery.data ?? [], [rosterQuery.data]);
  const ids = useMemo(() => roster.map((s) => s.id), [roster]);

  const attendanceQuery = useAttendanceDay(classId, iso, sectionId);
  const queryClient = useQueryClient();
  const records = useMemo(() => attendanceQuery.data ?? [], [attendanceQuery.data]);
  const saved = useMemo(() => savedInfo(records), [records]);
  const serverStatuses = useMemo(() => statusesFromRecords(records), [records]);

  // What the teacher changed on this screen, on top of what the server already has.
  const [edits, setEdits] = useState<StatusMap>({});
  const [draftHydrated, setDraftHydrated] = useState(false);
  const [draftRestored, setDraftRestored] = useState(false);
  const statuses = useMemo<StatusMap>(() => ({ ...serverStatuses, ...edits }), [serverStatuses, edits]);
  const [saving, setSaving] = useState(false);
  const submitLock = useSubmitLock();
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [queuedOffline, setQueuedOffline] = useState(false);
  const [legendOpen, setLegendOpen] = useState(() => !hasSeenLegend());
  const offline = useConnectivityStore((state) => state.offline);
  const queuedItems = useAttendanceQueueStore((state) => state.items);
  const queueSyncing = useAttendanceQueueStore((state) => state.syncing);
  const enqueueAttendance = useAttendanceQueueStore((state) => state.enqueue);
  const flushQueue = useAttendanceQueueStore((state) => state.flush);
  const removeQueued = useAttendanceQueueStore((state) => state.remove);
  const pendingQueued = queuedItems.filter((item) => item.status === 'pending');
  const failedQueued = queuedItems.filter((item) => item.status === 'failed');

  useEffect(() => {
    let active = true;
    if (!queueOwner) {
      setDraftHydrated(true);
      return;
    }
    void loadAttendanceDraft(queueOwner, classId, sectionId, iso).then((stored) => {
      if (!active) return;
      if (Object.keys(stored).length > 0) {
        setEdits((prev) => (Object.keys(prev).length > 0 ? prev : stored));
        setDraftRestored(true);
      }
      setDraftHydrated(true);
    });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [classId, sectionId, iso, queueOwner?.userId, queueOwner?.institutionId]);

  useEffect(() => {
    if (!draftHydrated || !queueOwner) return;
    void saveAttendanceDraft(queueOwner, classId, sectionId, iso, edits);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draftHydrated, classId, sectionId, iso, edits, queueOwner?.userId, queueOwner?.institutionId]);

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

  const markAllPresent = useCallback(() => {
    setEdits((prev) => {
      const next: StatusMap = { ...prev };
      for (const id of ids) {
        const current = next[id] ?? serverStatuses[id] ?? 'present';
        if (current !== 'present') next[id] = 'present';
      }
      return next;
    });
    setError(null);
  }, [ids, serverStatuses]);

  const discardDraft = useCallback(() => {
    setEdits({});
    setDraftRestored(false);
    if (queueOwner) void clearAttendanceDraft(queueOwner, classId, sectionId, iso);
  }, [classId, sectionId, iso]);

  const syncQueuedNow = useCallback(async () => {
    const { syncedItems } = await flushQueue(queueOwner, undefined, { retryFailed: true });
    for (const item of syncedItems) {
      await queryClient.invalidateQueries({
        queryKey: queryKeys.attendance.day(item.classId, item.iso, item.sectionId),
      });
      await queryClient.invalidateQueries({ queryKey: queryKeys.attendance.taken(item.iso) });
    }
  }, [flushQueue, queryClient, queueOwner]);

  const save = async () => {
    if (!institutionId || !queueOwner || roster.length === 0 || pending.length === 0 || !attendanceQuery.isSuccess) return;
    if (!submitLock.acquire()) return;
    setSaving(true);
    setError(null);
    const payload = pending.map((row) => ({ ...row, class_id: classId, attendance_date: iso }));
    try {
      if (useConnectivityStore.getState().offline) {
        await enqueueAttendance({ owner: queueOwner, classId, sectionId, classLabel, iso, records: payload });
        setEdits({});
        setDraftRestored(false);
        if (queueOwner) await clearAttendanceDraft(queueOwner, classId, sectionId, iso);
        setQueuedOffline(true);
        setDone(true);
        return;
      }
      await attendanceApi.markBulk(payload);
      // Re-read what the server now holds; Save stays busy until it is back, so a second tap cannot resend.
      const dayKey = queryKeys.attendance.day(classId, iso, sectionId);
      const prevUpdatedAt = queryClient.getQueryState(dayKey)?.dataUpdatedAt ?? 0;
      await queryClient.invalidateQueries({ queryKey: dayKey });
      await queryClient.invalidateQueries({ queryKey: queryKeys.attendance.taken(iso) });
      const postState = queryClient.getQueryState(dayKey);
      if (postState?.status === 'success' && (postState.dataUpdatedAt ?? 0) > prevUpdatedAt && !postState.error) {
        setEdits({});
      }
      setDraftRestored(false);
      if (queueOwner) await clearAttendanceDraft(queueOwner, classId, sectionId, iso);
      setQueuedOffline(false);
      setDone(true);
    } catch (e) {
      if (isConnectivityFailure(e)) {
        await enqueueAttendance({ owner: queueOwner, classId, sectionId, classLabel, iso, records: payload });
        setEdits({});
        setDraftRestored(false);
        if (queueOwner) await clearAttendanceDraft(queueOwner, classId, sectionId, iso);
        setQueuedOffline(true);
        setDone(true);
        return;
      }
      // Phase 11: a subject teacher tapping save must learn the class-teacher
      // rule, not stare at a generic failure.
      setError(toUserFacingError(e, t).message);
      errorHaptic();
    } finally {
      submitLock.release();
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
      ) : (rosterQuery.isError && rosterQuery.data === undefined) || (attendanceQuery.isError && attendanceQuery.data === undefined) ? (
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
              <View style={styles.listHeader}>
                {pendingQueued.length > 0 ? (
                  <View style={styles.draftBanner}>
                    <Ionicons name="cloud-upload-outline" size={16} color={colors.warnFg} />
                    <Text variant="caption" style={styles.draftText}>
                      {t('attendance.pendingSync', { count: pendingQueued.length })}
                    </Text>
                    {!offline ? (
                      <PressableScale
                        onPress={() => void syncQueuedNow()}
                        disabled={queueSyncing}
                        hitSlop={8}
                        accessibilityRole="button"
                        accessibilityLabel={t('attendance.syncNow')}
                      >
                        <Text variant="caption" style={styles.draftDiscard}>
                          {queueSyncing ? t('attendance.syncing') : t('attendance.syncNow')}
                        </Text>
                      </PressableScale>
                    ) : null}
                  </View>
                ) : null}
                {failedQueued.length > 0 ? (
                  <View style={styles.draftBanner}>
                    <Ionicons name="alert-circle-outline" size={16} color={colors.badFg} />
                    <Text variant="caption" style={styles.draftText}>
                      {t('attendance.syncFailed', { count: failedQueued.length })}
                    </Text>
                    {!offline ? (
                      <PressableScale
                        onPress={() => void syncQueuedNow()}
                        disabled={queueSyncing}
                        hitSlop={8}
                        accessibilityRole="button"
                        accessibilityLabel={t('attendance.syncNow')}
                      >
                        <Text variant="caption" style={styles.draftDiscard}>
                          {queueSyncing ? t('attendance.syncing') : t('attendance.syncNow')}
                        </Text>
                      </PressableScale>
                    ) : null}
                    <PressableScale
                      onPress={() => {
                        for (const item of failedQueued) void removeQueued(item.key);
                      }}
                      hitSlop={8}
                      accessibilityRole="button"
                      accessibilityLabel={t('attendance.discardFailed')}
                    >
                      <Text variant="caption" style={styles.draftDiscard}>
                        {t('attendance.discardFailed')}
                      </Text>
                    </PressableScale>
                  </View>
                ) : null}
                {draftRestored ? (
                  <View style={styles.draftBanner}>
                    <Ionicons name="cloud-offline-outline" size={16} color={colors.warnFg} />
                    <Text variant="caption" style={styles.draftText}>
                      {t('attendance.draftRestored')}
                    </Text>
                    <PressableScale onPress={discardDraft} hitSlop={8} accessibilityRole="button" accessibilityLabel={t('attendance.draftDiscard')}>
                      <Text variant="caption" style={styles.draftDiscard}>
                        {t('attendance.draftDiscard')}
                      </Text>
                    </PressableScale>
                  </View>
                ) : null}
                {counts.absent > 0 || counts.late > 0 ? (
                  <View style={styles.quickActionRow}>
                    <PressableScale
                      onPress={markAllPresent}
                      accessibilityRole="button"
                      accessibilityLabel={t('attendance.markAllPresent')}
                      style={styles.markAllBtn}
                    >
                      <Ionicons name="checkmark-done-outline" size={16} color={colors.accentInk} />
                      <Text variant="caption" style={styles.markAllText}>
                        {t('attendance.markAllPresent')}
                      </Text>
                    </PressableScale>
                  </View>
                ) : null}
                {legendOpen ? (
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
                ) : null}
              </View>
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
          title={queuedOffline ? t('attendance.queuedTitle') : t('attendance.doneTitle')}
          subtitle={
            queuedOffline
              ? t('attendance.queuedBody', { class: classLabel })
              : t('attendance.doneBody', { class: classLabel, present: counts.present, absent: counts.absent, late: counts.late })
          }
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
    listHeader: { gap: spacing.sm, marginBottom: spacing.sm },
    draftBanner: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm,
      borderRadius: radius.lg,
      backgroundColor: colors.warnBg,
    },
    draftText: { ...fonts.medium, flex: 1, color: colors.warnFg },
    draftDiscard: { ...fonts.semibold, color: colors.warnFg, textDecorationLine: 'underline' },
    quickActionRow: { flexDirection: 'row', justifyContent: 'flex-end' },
    markAllBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm,
      borderRadius: radius.full,
      backgroundColor: colors.accentTint,
    },
    markAllText: { ...fonts.semibold, color: colors.accentInk },
    legendWrap: { marginBottom: spacing.xs },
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

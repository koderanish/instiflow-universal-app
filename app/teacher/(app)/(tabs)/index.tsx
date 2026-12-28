import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, Text as RNText, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useSchool } from '@teacher/branding';
import { SchoolMark } from '@teacher/components/school-mark';
import { ClassTimeline, QuickActions, SectionHeader, type QuickAction } from '@teacher/components/today/today-sections';
import { TodaySkeleton } from '@teacher/components/today/today-skeleton';
import { UpNextCard } from '@teacher/components/today/up-next-card';
import { ErrorState } from '@teacher/components/ui/error-state';
import { Text } from '@teacher/components/ui/text';
import { useAttendanceTaken } from '@teacher/features/attendance/hooks';
import { assignedTargets, classTeacherSummary, classTeacherTargets as classTeacherTargetsOf, groupAssignedTargets } from '@teacher/features/classes/roles';
import { useClasses } from '@teacher/features/dashboard/hooks';
import { useMyDutyWallet } from '@teacher/features/duties/hooks';
import { usePeriods, useTimetable } from '@teacher/features/schedule/hooks';
import { buildDayPeriods, findClassForSlot, periodState, pickUpNext, weekdayKey, type DayPeriod } from '@teacher/features/today/plan';
import { generalMarksRoute, shouldShowScheduleTimeout } from '@teacher/features/today/today-actions';
import { useNow } from '@teacher/features/today/use-now';
import { nowIST, todayIST } from '@teacher/utils/date-ist';
import { monthName, useLocale, useT, weekdayName, type TKey } from '@teacher/i18n';
import { PressableScale } from '@teacher/motion/pressable-scale';
import { Reveal } from '@teacher/motion/reveal';
import { useAuthStore } from '@teacher/stores/auth-store';
import { fonts, radius, spacing, useStyles, useTheme, type Theme } from '@teacher/theme';
import { canAddStudentAsClassTeacher, canUseTeacherFeature } from '@teacher/access';
import { toUserFacingError } from '@teacher/utils/errors';
import { getFirstName } from '@teacher/utils/format';

function greetingKey(hour: number): TKey {
  if (hour < 12) return 'dashboard.greeting.morning';
  if (hour < 17) return 'dashboard.greeting.afternoon';
  return 'dashboard.greeting.evening';
}

/** Today: what is next, today's classes, what is waiting, and the four things a teacher does most. */
export default function TodayScreen() {
  const router = useRouter();
  const t = useT();
  const locale = useLocale();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const school = useSchool();
  const user = useAuthStore((state) => state.user);
  const now = useNow();
  const timetableQuery = useTimetable();
  const periodsQuery = usePeriods();
  const classesQuery = useClasses();
  const walletQuery = useMyDutyWallet(canUseTeacherFeature(user, 'duties'));
  const walletBalance = Number(walletQuery.data?.pending_payout ?? 0);
  const [scheduleWaitMs, setScheduleWaitMs] = useState(0);
  const [scheduleRetryNonce, setScheduleRetryNonce] = useState(0);

  const ist = useMemo(() => nowIST(now), [now]);
  const istWallClock = useMemo(() => new Date(ist.year, ist.month - 1, ist.day, ist.hour, ist.minute), [ist]);
  const day = weekdayKey(istWallClock);
  const classesForScope = useMemo(() => classesQuery.data ?? [], [classesQuery.data]);
  const myTargets = useMemo(() => assignedTargets(classesForScope), [classesForScope]);
  const myClassGroups = useMemo(() => groupAssignedTargets(myTargets), [myTargets]);
  // Canonical slots: scope is applied before dedupe inside buildDayPeriods,
  // the same rule Diary and Timetable use. Undefined targets = classes not
  // loaded yet; once known, scope fails closed.
  const dayPeriods = useMemo(
    () => buildDayPeriods(timetableQuery.data ?? [], periodsQuery.data ?? [], day, classesQuery.data === undefined ? undefined : myTargets),
    [timetableQuery.data, periodsQuery.data, day, classesQuery.data, myTargets],
  );
  const upNext = useMemo(() => pickUpNext(dayPeriods, istWallClock), [dayPeriods, istWallClock]);
  const classes = useMemo(() => classesQuery.data ?? [], [classesQuery.data]);
  const classTeacherTargets = useMemo(() => classTeacherTargetsOf(classes), [classes]);
  const hasStudentPerm = canUseTeacherFeature(user, 'addStudent');
  const hasSubjectPerm = canUseTeacherFeature(user, 'addSubject');
  // Class-teacher scope is the grant for adding own students (see access.ts).
  const canAddStudents = canAddStudentAsClassTeacher(user, classTeacherTargets.length > 0);
  const canAddSubjects = hasSubjectPerm && classTeacherTargets.length > 0;
  const showClassDataEntry = canAddStudents || canAddSubjects;
  const needsClassTeacherAssignment = !classesQuery.isPending && (hasStudentPerm || hasSubjectPerm) && classTeacherTargets.length === 0;
  const todayISO = useMemo(() => todayIST(now), [now]);
  const takenQuery = useAttendanceTaken(todayISO);
  const takenClassIds = useMemo(() => takenQuery.data ?? new Set<number>(), [takenQuery.data]);
  const entries = useMemo(
    () =>
      dayPeriods.map((period) => {
        const classId = findClassForSlot(period.slot, classes)?.id ?? null;
        return { period, state: periodState(period, istWallClock), taken: classId !== null && takenClassIds.has(classId) };
      }),
    [dayPeriods, istWallClock, classes, takenClassIds]
  );

  const openAttendance = (period: DayPeriod | null) => {
    const match = period ? findClassForSlot(period.slot, classes) : null;
    if (match) router.push({ pathname: '/teacher/(app)/attendance', params: { classId: String(match.id) } });
    else router.push('/teacher/(app)/attendance');
  };
  const openClass = (period: DayPeriod) => {
    const match = findClassForSlot(period.slot, classes);
    if (match) {
      router.push(`/teacher/(app)/classes/${match.id}`);
    } else if (classesQuery.isError) {
      void classesQuery.refetch();
    } else if (canUseTeacherFeature(user, 'diary')) {
      router.push('/teacher/(app)/(tabs)/diary');
    } else if (canUseTeacherFeature(user, 'schedule')) {
      router.push('/teacher/(app)/(tabs)/schedule');
    }
  };
  const openClassDataEntry = () => {
    const first = classTeacherTargets[0];
    if (first) {
      router.push({
        pathname: '/teacher/(app)/(tabs)/students',
        params: { classId: String(first.classId), sectionId: String(first.sectionId) },
      });
    } else {
      router.push('/teacher/(app)/(tabs)/students');
    }
  };

  const upNextClassId = upNext ? findClassForSlot(upNext.period.slot, classes)?.id : undefined;
  const upNextTaken = upNextClassId !== undefined && takenClassIds.has(upNextClassId);
  const classParams = upNextClassId === undefined ? undefined : { classId: String(upNextClassId) };

  const actions: QuickAction[] = [
    ...(canUseTeacherFeature(user, 'attendance')
      ? [{ key: 'attendance', label: 'dashboard.action.attendance', icon: 'checkmark-done', onPress: () => (classParams ? router.push({ pathname: '/teacher/(app)/attendance', params: classParams }) : router.push('/teacher/(app)/attendance')) } as QuickAction]
      : []),
    ...(canUseTeacherFeature(user, 'marks')
      ? [{ key: 'marks', label: 'dashboard.action.marks', icon: 'document-text', onPress: () => router.push(generalMarksRoute()) } as QuickAction]
      : []),
    ...(canUseTeacherFeature(user, 'homework')
      ? [{ key: 'homework', label: 'dashboard.action.homework', icon: 'create', onPress: () => (classParams ? router.push({ pathname: '/teacher/(app)/assignments/create', params: classParams }) : router.push('/teacher/(app)/assignments/create')) } as QuickAction]
      : []),
    ...(canUseTeacherFeature(user, 'messages')
      ? [{ key: 'message', label: 'dashboard.action.message', icon: 'chatbubble-ellipses', onPress: () => router.push('/teacher/(app)/(tabs)/messages') } as QuickAction]
      : []),
  ];

  const loading = timetableQuery.isPending || periodsQuery.isPending;
  // Timetable/periods can hang behind a 30s API timeout plus retries.
  // After a short wait, stop hiding the whole Today screen behind a
  // skeleton: show a retry card and keep classes/quick actions usable.
  const scheduleTimedOut = shouldShowScheduleTimeout(loading, scheduleWaitMs);
  useEffect(() => {
    if (!loading) {
      setScheduleWaitMs(0);
      return;
    }
    setScheduleWaitMs(0);
    const startedAt = Date.now();
    const timer = setInterval(() => setScheduleWaitMs(Date.now() - startedAt), 500);
    return () => clearInterval(timer);
  }, [loading, scheduleRetryNonce]);
  const scheduleError = timetableQuery.isError || periodsQuery.isError;
  const scheduleErrorObj = timetableQuery.error ?? periodsQuery.error;
  const passwordChangeRequired = scheduleError && toUserFacingError(scheduleErrorObj, t).action === 'change_password';
  const auxiliaryError = !scheduleError && (classesQuery.isError || takenQuery.isError);
  const refreshing = timetableQuery.isRefetching || periodsQuery.isRefetching || classesQuery.isRefetching || takenQuery.isRefetching || walletQuery.isRefetching;
  const refresh = () => {
    setScheduleWaitMs(0);
    setScheduleRetryNonce((value) => value + 1);
    void useAuthStore.getState().refreshProfile();
    void timetableQuery.refetch();
    void periodsQuery.refetch();
    void classesQuery.refetch();
    void takenQuery.refetch();
    void walletQuery.refetch();
  };

  if (!user) {
    return null;
  }

  const firstName = user.full_name ? getFirstName(user.full_name) : '';
  const dateLine = t('dashboard.date', { weekday: weekdayName(locale, ist.weekday), day: ist.day, month: monthName(locale, ist.month) });
  const classSummary = classTeacherSummary(classes);
  const onboardingTitle =
    canAddStudents && canAddSubjects
      ? 'Add Students & Subjects'
      : canAddStudents
        ? 'Add Students to My Class'
        : 'Add Subjects to My Class';

  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.accent} />}
      >
        <Reveal index={0} style={styles.header}>
          <SchoolMark size={40} />
          <Text variant="label" numberOfLines={1} style={styles.schoolName}>
            {school.name}
          </Text>
          {canUseTeacherFeature(user, 'duties') ? (
          <PressableScale
            accessibilityRole="button"
            accessibilityLabel="Duty wallet"
            hitSlop={4}
            onPress={() => router.push('/teacher/(app)/duties')}
            style={styles.walletPill}
          >
            <Ionicons name="wallet-outline" size={16} color={colors.accent} />
            <Text variant="caption" style={styles.walletText} tabular>
              {walletQuery.data ? `₹${walletBalance.toLocaleString('en-IN')}` : '₹—'}
            </Text>
          </PressableScale>
          ) : null}
          {canUseTeacherFeature(user, 'notifications') ? (
          <PressableScale accessibilityRole="button" accessibilityLabel={t('dashboard.notifications')} hitSlop={4} onPress={() => router.push('/teacher/(app)/notifications')} style={styles.bell}>
            <Ionicons name="notifications-outline" size={20} color={colors.ink} />
          </PressableScale>
          ) : null}
        </Reveal>

        <Reveal index={1} style={styles.greeting}>
          <RNText maxFontSizeMultiplier={1.2} style={styles.greetingTitle}>
            {t(greetingKey(ist.hour))}
            {firstName ? `, ${firstName}` : ''}
          </RNText>
          <Text variant="caption">{dateLine}</Text>
        </Reveal>

        {loading && !scheduleTimedOut ? (
          <TodaySkeleton />
        ) : (
          <>
            {showClassDataEntry ? (
              <Reveal index={2}>
                <PressableScale
                  accessibilityRole="button"
                  accessibilityLabel={onboardingTitle}
                  onPress={openClassDataEntry}
                  style={styles.onboardingCard}
                >
                  <View style={styles.onboardingIcon}>
                    <Ionicons name="person-add-outline" size={22} color={colors.accent} />
                  </View>
                  <View style={styles.onboardingCopy}>
                    <Text variant="label" style={styles.onboardingTitle}>
                      {onboardingTitle}
                    </Text>
                    <Text variant="caption" numberOfLines={1}>
                      {classSummary} · Tap to manage roster
                    </Text>
                  </View>
                  <Ionicons name="chevron-forward" size={18} color={colors.accent} />
                </PressableScale>
              </Reveal>
            ) : needsClassTeacherAssignment ? (
              <Reveal index={2}>
                <View style={styles.onboardingCard}>
                  <View style={styles.onboardingIcon}>
                    <Ionicons name="information-circle-outline" size={22} color={colors.accent} />
                  </View>
                  <View style={styles.onboardingCopy}>
                    <Text variant="label" style={styles.onboardingTitle}>
                      Class Data Entry Enabled
                    </Text>
                    <Text variant="caption">
                      Ask your school admin to make you class teacher of a section.
                    </Text>
                  </View>
                </View>
              </Reveal>
            ) : null}

            <Reveal index={2}>
              {passwordChangeRequired ? (
                <View accessibilityRole="alert" style={styles.doneCard}>
                  <ErrorState error={scheduleErrorObj} onRetry={refresh} />
                </View>
              ) : scheduleError ? (
                <View accessibilityRole="alert" style={styles.doneCard}>
                  <View style={[styles.doneIcon, { backgroundColor: colors.badBg }]}>
                    <Ionicons name="alert-circle-outline" size={26} color={colors.badFg} />
                  </View>
                  <Text variant="title">{t('dashboard.timeline.title')}</Text>
                  <Text variant="caption" style={styles.centered}>
                    {t('dashboard.timeline.error')}
                  </Text>
                  <PressableScale accessibilityRole="button" onPress={refresh} hitSlop={8} style={styles.retryButton}>
                    <Text variant="label" color="primaryColor">{t('common.tryAgain')}</Text>
                  </PressableScale>
                </View>
              ) : loading && scheduleTimedOut ? (
                <View accessibilityRole="alert" style={styles.doneCard}>
                  <View style={[styles.doneIcon, { backgroundColor: colors.badBg }]}>
                    <Ionicons name="alert-circle-outline" size={26} color={colors.badFg} />
                  </View>
                  <Text variant="title">{t('dashboard.timeline.title')}</Text>
                  <Text variant="caption" style={styles.centered}>
                    {t('dashboard.timeline.error')}
                  </Text>
                  <PressableScale accessibilityRole="button" onPress={refresh} hitSlop={8} style={styles.retryButton}>
                    <Text variant="label" color="primaryColor">{t('common.tryAgain')}</Text>
                  </PressableScale>
                </View>
              ) : upNext ? (
                <UpNextCard upNext={upNext} taken={upNextTaken} onTakeAttendance={canUseTeacherFeature(user, 'attendance') ? () => openAttendance(upNext.period) : undefined} />
              ) : (
                <View style={styles.doneCard}>
                  <View style={styles.doneIcon}>
                    <Ionicons name={dayPeriods.length > 0 ? 'checkmark-done' : 'sunny'} size={26} color={colors.goodFg} />
                  </View>
                  <Text variant="title">{t(dayPeriods.length > 0 ? 'dashboard.allDone.title' : 'dashboard.noClasses.title')}</Text>
                  <Text variant="caption" style={styles.centered}>
                    {t(dayPeriods.length > 0 ? 'dashboard.allDone.message' : 'dashboard.noClasses.message')}
                  </Text>
                </View>
              )}
            </Reveal>

            {auxiliaryError ? (
              <PressableScale accessibilityRole="alert" onPress={refresh} style={styles.warningBanner}>
                <Ionicons name="alert-circle-outline" size={18} color={colors.badFg} />
                <Text variant="caption" style={styles.warningText}>
                  {t('errors.genericTitle')} — {t('common.tryAgain')}
                </Text>
              </PressableScale>
            ) : null}

            {!scheduleError && dayPeriods.length > 0 ? (
              <View>
                <Reveal index={3}>
                  <SectionHeader title={t('dashboard.timeline.title')} countText={t('dashboard.timeline.count', { count: dayPeriods.length })} />
                </Reveal>
                <ClassTimeline entries={entries} onOpen={openClass} />
              </View>
            ) : null}

            <Reveal index={4}>
              <SectionHeader title={t('dashboard.myClasses')} countText={myClassGroups.length ? String(myClassGroups.length) : undefined} />
              {classesQuery.isPending ? (
                <Text variant="caption">{t('common.loading')}</Text>
              ) : classesQuery.isError && myTargets.length === 0 ? (
                <Text variant="caption">{t('errors.genericTitle')} — {t('common.tryAgain')}</Text>
              ) : myTargets.length === 0 ? (
                <Text variant="caption">{t('dashboard.myClassesEmpty')}</Text>
              ) : (
                <View style={styles.myClasses}>
                  {myClassGroups.map((group) => (
                    <PressableScale
                      key={group.key}
                      accessibilityRole="button"
                      accessibilityLabel={`${group.label}, ${group.subtitle}`}
                      onPress={() =>
                        router.push({
                          pathname: '/teacher/(app)/classes/[id]',
                          params: {
                            id: String(group.classId),
                            ...(group.sectionId !== null ? { sectionId: String(group.sectionId) } : {}),
                          },
                        } as never)
                      }
                      style={styles.myClassCard}
                    >
                      <View style={styles.myClassIcon}>
                        <Ionicons name="school-outline" size={20} color={colors.accent} />
                      </View>
                      <View style={styles.myClassCopy}>
                        <Text variant="label" numberOfLines={1}>{group.label}</Text>
                        <Text variant="caption" numberOfLines={2}>
                          {group.subtitle}
                        </Text>
                      </View>
                      <Ionicons name="chevron-forward" size={18} color={colors.faint} />
                    </PressableScale>
                  ))}
                  <View style={styles.myClassLinks}>
                    {canUseTeacherFeature(user, 'students') ? (
                      <PressableScale accessibilityRole="button" onPress={() => router.push('/teacher/(app)/(tabs)/students')} style={styles.myClassLink}>
                        <Ionicons name="people-outline" size={18} color={colors.accent} />
                        <Text variant="label">{t('dashboard.students')}</Text>
                      </PressableScale>
                    ) : null}
                    {canUseTeacherFeature(user, 'schedule') ? (
                      <PressableScale accessibilityRole="button" onPress={() => router.push('/teacher/(app)/(tabs)/schedule')} style={styles.myClassLink}>
                        <Ionicons name="calendar-outline" size={18} color={colors.accent} />
                        <Text variant="label">{t('dashboard.timetable')}</Text>
                      </PressableScale>
                    ) : null}
                  </View>
                </View>
              )}
            </Reveal>

            <Reveal index={5}>
              <QuickActions actions={actions} />
            </Reveal>
          </>
        )}
      </ScrollView>
    </View>
  );
}

const createStyles = ({ colors, shadow }: Theme) =>
  StyleSheet.create({
    screen: { flex: 1, backgroundColor: colors.bg },
    content: { width: '100%', maxWidth: 760, alignSelf: 'center', paddingHorizontal: spacing.xl, paddingTop: spacing.sm, paddingBottom: spacing.huge, gap: spacing.xxl },
    header: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm + 2 },
    schoolName: { flex: 1 },
    walletPill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      height: 40,
      paddingHorizontal: 12,
      borderRadius: 20,
      backgroundColor: colors.card,
      ...shadow.card,
    },
    walletText: { ...fonts.semibold, fontSize: 13, color: colors.ink },
    bell: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.card, alignItems: 'center', justifyContent: 'center', ...shadow.card },
    greeting: { gap: 4 },
    greetingTitle: { ...fonts.semibold, fontSize: 28, lineHeight: 33, letterSpacing: -0.6, color: colors.ink },
    onboardingCard: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md,
      paddingHorizontal: spacing.lg,
      paddingVertical: spacing.md + 2,
      backgroundColor: colors.card,
      borderRadius: radius.lg,
      borderWidth: 1,
      borderColor: colors.accentTint,
      ...shadow.card,
    },
    onboardingIcon: {
      width: 42,
      height: 42,
      borderRadius: 21,
      backgroundColor: colors.accentTint,
      alignItems: 'center',
      justifyContent: 'center',
    },
    onboardingCopy: { flex: 1, gap: 2 },
    onboardingTitle: { ...fonts.semibold, color: colors.ink },
    doneCard: { alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.xxxl, paddingHorizontal: spacing.xl, backgroundColor: colors.card, borderRadius: radius.hero, ...shadow.card },
    doneIcon: { width: 56, height: 56, borderRadius: 28, backgroundColor: colors.goodBg, alignItems: 'center', justifyContent: 'center', marginBottom: spacing.xs },
    centered: { textAlign: 'center' },
    retryButton: { minHeight: 44, justifyContent: 'center', paddingHorizontal: spacing.lg },
    warningBanner: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingHorizontal: spacing.md, paddingVertical: spacing.sm, borderRadius: radius.md, backgroundColor: colors.badBg },
    warningText: { flex: 1, color: colors.badFg },
    myClasses: { gap: spacing.sm, marginTop: spacing.sm },
    myClassCard: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.lg, backgroundColor: colors.card, borderRadius: radius.lg, ...shadow.card },
    myClassIcon: { width: 40, height: 40, borderRadius: 14, backgroundColor: colors.accentTint, alignItems: 'center', justifyContent: 'center' },
    myClassCopy: { flex: 1, gap: 2, minWidth: 0 },
    myClassLinks: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
    myClassLink: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 44, paddingHorizontal: spacing.lg, backgroundColor: colors.card, borderRadius: radius.full, ...shadow.card },
  });

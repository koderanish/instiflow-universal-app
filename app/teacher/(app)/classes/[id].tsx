import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import Animated, { LinearTransition } from 'react-native-reanimated';

import { canUseTeacherFeature } from '@teacher/access';
import { RoleBadges } from '@teacher/components/classes/role-badges';
import { CollapsingScreen } from '@teacher/components/collapsing-screen';
import { ActionTile, BackButton, Card, ChoiceChip, EmptyState, ErrorState, ListItem, SkeletonList, Text } from '@teacher/components/ui';
import { assignedTargets, groupAssignedTargets, pickClassGroup, sectionsOfClass, studentCountFor, teachesClass } from '@teacher/features/classes/roles';
import { useClasses } from '@teacher/features/dashboard/hooks';
import { useClassDetail } from '@teacher/features/classes/hooks';
import { useStudents } from '@teacher/features/students/hooks';
import { useT } from '@teacher/i18n';
import { enterRise, layoutTransition } from '@teacher/motion/presets';
import { PressableScale } from '@teacher/motion/pressable-scale';
import { Reveal } from '@teacher/motion/reveal';
import { useAuthStore } from '@teacher/stores/auth-store';
import { fonts, spacing, useStyles, useTheme, type Theme } from '@teacher/theme';

/** How many students the hub previews before "See all". */
const PREVIEW_COUNT = 4;

/** Class hub: five big actions for this class, then a short look at its students. */
export default function ClassDetailScreen() {
  const router = useRouter();
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const params = useLocalSearchParams<{ id: string; sectionId?: string }>();
  const wantedSectionId = params.sectionId ? Number(params.sectionId) : null;
  const classId = Number(params.id);
  const validId = Number.isInteger(classId);

  const user = useAuthStore((state) => state.user);
  const classesQuery = useClasses();
  const mineRaw = classesQuery.data?.find((c) => c.id === classId);
  const myTargets = assignedTargets(classesQuery.data ?? []).filter((target) => target.classId === classId);
  const mine = myTargets.length > 0 ? mineRaw : undefined;
  const assignedKnown = classesQuery.data !== undefined;
  // Assigned classes only: an unassigned class id (deep link, stale tap)
  // shows a clear message and never loads its students.
  const classQuery = useClassDetail(classId);
  // Every section of this class that is hers (class teacher or subject),
  // and the exact grouped card that was tapped. A named section that is
  // not hers fails closed below — it must never fall back to her
  // class-teacher section (1 B opened 1 A students that way).
  const sections = mine
    ? sectionsOfClass(mine).map((sec) => ({ id: sec.id, name: sec.name, student_count: sec.studentCount, classTeacher: sec.classTeacher }))
    : [];
  const groups = groupAssignedTargets(myTargets);
  const group = pickClassGroup(groups, wantedSectionId);
  const section =
    sections.find((x) => x.id === group?.sectionId) ??
    (group && group.sectionId !== null
      ? { id: group.sectionId, name: group.sectionName ?? '', student_count: 0, classTeacher: group.isClassTeacher }
      : null);
  const sectionView = section !== null;

  const rosterSectionId = section?.id ?? group?.sectionId ?? undefined;
  const studentsQuery = useStudents(validId ? { classId, sectionId: rosterSectionId } : undefined, Boolean(mine));

  // Attendance belongs to the tapped section only when she is its class
  // teacher — being class teacher of 1 A gives no 1 B attendance.
  const canAttend = group?.isClassTeacher ?? false;
  const canTeach = Boolean(mine) && teachesClass(mine!);
  const showTeachGroup = canTeach || !sectionView;
  const data = classQuery.data;
  const classTitle = group ? group.label : data ? data.name : t('classes.detail.title');
  const title = section && !canTeach && data ? `${data.name} · ${section.name}` : classTitle;
  const studentCount = section ? (canTeach ? null : section.student_count) : mine ? studentCountFor(mine) : null;
  const back = (
    <BackButton
      onBack={() => (router.canGoBack() ? router.back() : router.replace('/teacher/(app)/(tabs)'))}
    />
  );

  if (assignedKnown && validId && (!mine || (wantedSectionId !== null && group === null))) {
    return (
      <CollapsingScreen title={t('classes.detail.title')} leading={back}>
        <EmptyState
          icon="people-outline"
          title={t('students.notAssignedTitle')}
          message={t('students.notAssignedMessage')}
        />
      </CollapsingScreen>
    );
  }

  if (!validId) {
    return (
      <CollapsingScreen title={t('classes.detail.title')} leading={back}>
        <Card>
          <Text variant="caption" style={styles.centered}>
            {t('classes.detail.invalid')}
          </Text>
        </Card>
      </CollapsingScreen>
    );
  }

  const classParam = String(classId);
  const logClassKey = group ? `${group.className}${group.sectionName ? ` · ${group.sectionName}` : ''}` : classTitle;
  const previewStudents = (studentsQuery.data ?? []).slice(0, PREVIEW_COUNT);
  const sectionParam = rosterSectionId ? { sectionId: String(rosterSectionId) } : {};
  const seeAll = () => router.push({ pathname: '/teacher/(app)/(tabs)/students', params: { classId: classParam, ...sectionParam } });
  const sectionLabel = section ? `${data?.name ?? mine?.name ?? ''} ${section.name}`.trim() : '';

  return (
    <CollapsingScreen
      title={title}
      subtitle={studentCount !== null ? t('classes.students', { count: studentCount }) : undefined}
      leading={back}
      refreshing={classQuery.isRefetching}
      onRefresh={() => {
        void classQuery.refetch();
        void studentsQuery.refetch();
      }}
    >
      {classQuery.isError ? (
        <Card>
          <ErrorState error={classQuery.error} onRetry={() => void classQuery.refetch()} />
        </Card>
      ) : null}

      {mine ? <RoleBadges schoolClass={mine} group={group} /> : null}
      {group && group.subjects.length > 0 ? (
        <Text variant="caption">{group.subtitle}</Text>
      ) : null}

      {section ? (
        <Card>
          <Text variant="title" style={styles.sectionTitle}>
            {group?.isClassTeacher
              ? t('classes.detail.mySection', { section: sectionLabel })
              : sectionLabel}
          </Text>
          <Text variant="caption">{t('classes.students', { count: section.student_count })}</Text>
          {groups.length > 1 ? (
            <View style={styles.chips} accessibilityRole="radiogroup">
              {groups.map((g) => (
                <ChoiceChip
                  key={g.key}
                  label={g.sectionName ?? g.label}
                  selected={g.sectionId === section.id}
                  onPress={() =>
                    g.sectionId !== null &&
                    router.setParams({ sectionId: String(g.sectionId) })
                  }
                />
              ))}
            </View>
          ) : null}
        </Card>
      ) : null}

      {canAttend && canUseTeacherFeature(user, 'attendance') ? (
        <View style={styles.grid}>
          <ActionTile
            index={0}
            tone="accent"
            icon="checkmark-done"
            label={t('classes.detail.module.attendance')}
            onPress={() => router.push({ pathname: '/teacher/(app)/attendance', params: { classId: classParam, ...sectionParam } })}
          />
          {sectionView && canUseTeacherFeature(user, 'students') ? <ActionTile index={1} icon="people" label={t('classes.detail.tab.students')} onPress={seeAll} /> : null}
        </View>
      ) : null}

      {canAttend && canUseTeacherFeature(user, 'attendance') ? (
        <Reveal index={2}>
          <PressableScale
            accessibilityRole="link"
            onPress={() => router.push({ pathname: '/teacher/(app)/attendance/history', params: { classId: classParam, ...sectionParam } })}
            hitSlop={12}
            style={styles.historyLink}
          >
            <Ionicons name="calendar-outline" size={16} color={colors.accentInk} />
            <Text style={styles.seeAllText}>{t('atthistory.link')}</Text>
          </PressableScale>
        </Reveal>
      ) : null}

      {showTeachGroup ? (
        <>
          {sectionView && canTeach ? (
            <Text variant="title" style={styles.sectionTitle}>
              {t('classes.detail.teaching')}
            </Text>
          ) : null}
          <View style={styles.grid}>
            {canTeach && canUseTeacherFeature(user, 'marks') ? (
              <ActionTile index={3} icon="ribbon" label={t('classes.detail.module.marks')} onPress={() => router.push({ pathname: '/teacher/(app)/marks', params: { classId: classParam, ...sectionParam } })} />
            ) : null}
            {canTeach && canUseTeacherFeature(user, 'homework') ? (
              <ActionTile
                index={4}
                icon="document-text"
                label={t('classes.detail.homework')}
                onPress={() => router.push({ pathname: '/teacher/(app)/(tabs)/assignments', params: { classId: classParam, ...sectionParam } })}
              />
            ) : null}
            {canTeach && canUseTeacherFeature(user, 'diary') ? (
              <ActionTile
                index={5}
                icon="book"
                label={t('classes.detail.module.classlog')}
                onPress={() => router.push({ pathname: '/teacher/(app)/class-log', params: { view: 'history', className: logClassKey, classId: classParam, ...sectionParam, ...(group?.targets.find((target) => target.teaches) ? { targetKey: group.targets.find((target) => target.teaches)!.key } : {}) } })}
              />
            ) : null}
            {canTeach && canUseTeacherFeature(user, 'syllabus') ? (
              <ActionTile
                index={6}
                icon="library"
                label={t('classes.detail.module.syllabus')}
                onPress={() => router.push({ pathname: '/teacher/(app)/syllabus', params: { class: logClassKey, classId: classParam, ...sectionParam } })}
              />
            ) : null}
            {canUseTeacherFeature(user, 'students') && !(canAttend && canUseTeacherFeature(user, 'attendance')) ? (
              <ActionTile index={7} icon="people" label={t('classes.detail.tab.students')} onPress={seeAll} />
            ) : null}
          </View>
        </>
      ) : null}

      <Animated.View entering={enterRise(7)} layout={layoutTransition}>
        <View style={styles.sectionHeader}>
          <Text variant="title" style={styles.sectionTitle}>
            {t('classes.detail.tab.students')}
          </Text>
          {previewStudents.length > 0 ? (
            <PressableScale onPress={seeAll} hitSlop={12} accessibilityRole="button" style={styles.seeAll}>
              <Text style={styles.seeAllText}>{t('classes.detail.seeAll')}</Text>
            </PressableScale>
          ) : null}
        </View>

        {studentsQuery.isPending ? (
          <SkeletonList count={3} label={t('classes.detail.loadingStudents')} />
        ) : studentsQuery.isError ? (
          <Card>
            <ErrorState error={studentsQuery.error} onRetry={() => void studentsQuery.refetch()} />
          </Card>
        ) : previewStudents.length === 0 ? (
          <Text variant="caption">{t('classes.detail.noStudents')}</Text>
        ) : (
          previewStudents.map((student) => (
            <ListItem
              key={student.id}
              title={student.full_name}
              subtitle={student.admission_no}
              onPress={() => router.push(`/teacher/(app)/students/${student.id}`)}
            />
          ))
        )}
      </Animated.View>
    </CollapsingScreen>
  );
}

const createStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    centered: { textAlign: 'center' },
    chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.md },
    grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
    sectionHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: spacing.md },
    sectionTitle: { fontSize: 18 },
    historyLink: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 44 },
    seeAll: { minHeight: 32, justifyContent: 'center' },
    seeAllText: { ...fonts.semibold, fontSize: 14, color: colors.accentInk },
  });

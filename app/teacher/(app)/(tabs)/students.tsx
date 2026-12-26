import { useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import Animated, { LinearTransition } from 'react-native-reanimated';

import { classesApi, studentsApi } from '@teacher/api/services';
import type { StudentRecord } from '@teacher/api/services/students.service';
import { CollapsingScreen } from '@teacher/components/collapsing-screen';
import {
  Badge,
  BackButton,
  BottomSheet,
  Button,
  Card,
  ChoiceChip,
  EmptyState,
  ErrorState,
  Input,
  ListItem,
  SearchInput,
  SkeletonList,
  Text,
} from '@teacher/components/ui';
import { queryKeys } from '@teacher/constants/query-keys';
import { useClasses } from '@teacher/features/classes/hooks';
import { classTeacherSectionsOf } from '@teacher/features/classes/roles';
import { useInfiniteStudents } from '@teacher/features/students/hooks';
import { useT } from '@teacher/i18n';
import { useAuthStore } from '@teacher/stores/auth-store';
import { fonts, radius, spacing, useStyles, type Theme } from '@teacher/theme';
import { hasPermission } from '@teacher/types/auth';

type Section = { letter: string; students: StudentRecord[] };
type ClassTeacherTarget = { classId: number; className: string; sectionId: number; sectionName: string };

/** The server gets the search after the teacher stops typing; the loaded pages are filtered right away. */
const SEARCH_DEBOUNCE_MS = 350;

const letterOf = (name: string): string => name.trim().charAt(0).toLocaleUpperCase() || '#';

/** Sorts A to Z and groups by first letter, so the list reads like a contacts book. */
function groupAlphabetically(students: StudentRecord[]): Section[] {
  const sorted = [...students].sort((a, b) => a.full_name.localeCompare(b.full_name));
  const sections: Section[] = [];
  for (const student of sorted) {
    const letter = letterOf(student.full_name);
    const last = sections[sections.length - 1];
    if (last && last.letter === letter) last.students.push(student);
    else sections.push({ letter, students: [student] });
  }
  return sections;
}

/** Students tab: search on top, then an A to Z list. Pass `classId` to see a single class. */
export default function StudentsScreen() {
  const router = useRouter();
  const t = useT();
  const styles = useStyles(createStyles);
  const queryClient = useQueryClient();
  const user = useAuthStore((s) => s.user);
  const params = useLocalSearchParams<{ classId?: string; sectionId?: string }>();
  const classId = params.classId ? Number(params.classId) : NaN;
  const classFilter = Number.isInteger(classId) ? { classId } : undefined;
  const sectionId = params.sectionId ? Number(params.sectionId) : NaN;
  const sectionFilter = classFilter && Number.isInteger(sectionId) ? sectionId : undefined;
  const [search, setSearch] = useState('');
  const [serverSearch, setServerSearch] = useState('');
  useEffect(() => {
    const timer = setTimeout(() => setServerSearch(search.trim()), SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [search]);
  const studentsQuery = useInfiniteStudents({ classId: classFilter?.classId, sectionId: sectionFilter, search: serverSearch || undefined });
  const classesQuery = useClasses();

  const classTeacherTargets = useMemo<ClassTeacherTarget[]>(() => {
    const list: ClassTeacherTarget[] = [];
    for (const c of classesQuery.data ?? []) {
      for (const sec of classTeacherSectionsOf(c)) {
        list.push({
          classId: c.id,
          className: c.name,
          sectionId: sec.id,
          sectionName: sec.name,
        });
      }
    }
    return list;
  }, [classesQuery.data]);

  const classTeacherClasses = useMemo(() => {
    const map = new Map<number, string>();
    for (const item of classTeacherTargets) map.set(item.classId, item.className);
    return [...map.entries()].map(([id, name]) => ({ id, name }));
  }, [classTeacherTargets]);

  const canAddStudents = hasPermission(user, 'masterData.manageStudents') && classTeacherTargets.length > 0;
  const canAddSubjects = hasPermission(user, 'academics.manageAcademics') && classTeacherClasses.length > 0;

  // Quick Add Student sheet state
  const [showAddStudent, setShowAddStudent] = useState(false);
  const [selectedTargetKey, setSelectedTargetKey] = useState<string>('');
  const [studentName, setStudentName] = useState('');
  const [admissionNo, setAdmissionNo] = useState('');
  const [rollNo, setRollNo] = useState('');
  const [gender, setGender] = useState<'male' | 'female' | 'other'>('male');
  const [guardianName, setGuardianName] = useState('');
  const [guardianRelation, setGuardianRelation] = useState<'Father' | 'Mother' | 'Guardian'>('Father');
  const [parentPhone, setParentPhone] = useState('');
  const [studentBusy, setStudentBusy] = useState(false);
  const [studentError, setStudentError] = useState<string | null>(null);
  const [studentBanner, setStudentBanner] = useState<string | null>(null);

  // Quick Add Subject sheet state
  const [showAddSubject, setShowAddSubject] = useState(false);
  const [subjectClassId, setSubjectClassId] = useState<number | null>(null);
  const [subjectName, setSubjectName] = useState('');
  const [subjectCode, setSubjectCode] = useState('');
  const [subjectBusy, setSubjectBusy] = useState(false);
  const [subjectError, setSubjectError] = useState<string | null>(null);
  const [subjectBanner, setSubjectBanner] = useState<string | null>(null);

  const activeTarget = useMemo(() => {
    if (!classTeacherTargets.length) return null;
    if (selectedTargetKey) {
      const hit = classTeacherTargets.find((x) => `${x.classId}:${x.sectionId}` === selectedTargetKey);
      if (hit) return hit;
    }
    if (sectionFilter) {
      const hit = classTeacherTargets.find((x) => x.sectionId === sectionFilter);
      if (hit) return hit;
    }
    if (classFilter) {
      const hit = classTeacherTargets.find((x) => x.classId === classFilter.classId);
      if (hit) return hit;
    }
    return classTeacherTargets[0];
  }, [classTeacherTargets, selectedTargetKey, sectionFilter, classFilter]);

  const activeSubjectClass = useMemo(() => {
    if (!classTeacherClasses.length) return null;
    if (subjectClassId) {
      const hit = classTeacherClasses.find((c) => c.id === subjectClassId);
      if (hit) return hit;
    }
    if (classFilter) {
      const hit = classTeacherClasses.find((c) => c.id === classFilter.classId);
      if (hit) return hit;
    }
    return classTeacherClasses[0];
  }, [classTeacherClasses, subjectClassId, classFilter]);

  const openAddStudent = () => {
    setStudentError(null);
    setStudentBanner(null);
    setShowAddStudent(true);
  };

  const openAddSubject = () => {
    setSubjectError(null);
    setSubjectBanner(null);
    setShowAddSubject(true);
  };

  const handleSaveStudent = async (keepOpen: boolean) => {
    if (!activeTarget) return;
    const name = studentName.trim();
    const adm = admissionNo.trim();
    if (!name) {
      setStudentError('Please enter student full name.');
      return;
    }
    if (!adm) {
      setStudentError('Please enter admission number.');
      return;
    }
    setStudentBusy(true);
    setStudentError(null);
    setStudentBanner(null);
    try {
      const parsedRoll = rollNo.trim() ? Number(rollNo.trim()) : undefined;
      await studentsApi.create({
        full_name: name,
        admission_no: adm,
        class_id: activeTarget.classId,
        section_id: activeTarget.sectionId,
        roll_number: parsedRoll && Number.isFinite(parsedRoll) ? parsedRoll : undefined,
        gender,
        guardian_name: guardianName.trim() || undefined,
        guardian_relation: guardianName.trim() || parentPhone.trim() ? guardianRelation : undefined,
        parent_phone: parentPhone.trim() || undefined,
      });
      await queryClient.invalidateQueries({ queryKey: queryKeys.classes.all });
      setStudentName('');
      setAdmissionNo('');
      setRollNo('');
      setGuardianName('');
      setParentPhone('');
      if (keepOpen) {
        setStudentBanner(`Added ${name} to ${activeTarget.className} ${activeTarget.sectionName}.`);
      } else {
        setShowAddStudent(false);
      }
    } catch (err: any) {
      setStudentError(err?.message || 'Could not add student. Check admission number and try again.');
    } finally {
      setStudentBusy(false);
    }
  };

  const handleSaveSubject = async (keepOpen: boolean) => {
    if (!activeSubjectClass) return;
    const name = subjectName.trim();
    if (!name) {
      setSubjectError('Please enter subject name.');
      return;
    }
    setSubjectBusy(true);
    setSubjectError(null);
    setSubjectBanner(null);
    try {
      await classesApi.createSubject({
        name,
        code: subjectCode.trim() || undefined,
        classId: activeSubjectClass.id,
      });
      await queryClient.invalidateQueries({ queryKey: queryKeys.classes.all });
      setSubjectName('');
      setSubjectCode('');
      if (keepOpen) {
        setSubjectBanner(`Added "${name}" to ${activeSubjectClass.name}.`);
      } else {
        setShowAddSubject(false);
      }
    } catch (err: any) {
      setSubjectError(err?.message || 'Could not add subject. It may already exist in this class.');
    } finally {
      setSubjectBusy(false);
    }
  };

  const all = studentsQuery.items;
  const sections = useMemo(() => {
    const needle = search.trim().toLowerCase();
    const students = (all ?? []).filter(
      (s) => !needle || s.full_name.toLowerCase().includes(needle) || (s.admission_no ?? '').toLowerCase().includes(needle),
    );
    return groupAlphabetically(students);
  }, [all, search]);

  const searching = search.trim().length > 0;
  let rowIndex = 0;

  return (
    <CollapsingScreen
      title={t('students.title')}
      leading={classFilter ? <BackButton onBack={() => router.back()} /> : undefined}
      refreshing={studentsQuery.isRefetching}
      onRefresh={() => void studentsQuery.refetch()}
    >
      <SearchInput value={search} onChangeText={setSearch} placeholder={t('students.searchPlaceholder')} />

      {canAddStudents || canAddSubjects ? (
        <View style={styles.actionRow}>
          {canAddStudents ? (
            <View style={styles.actionBtn}>
              <Button label="+ Add Student" onPress={openAddStudent} />
            </View>
          ) : null}
          {canAddSubjects ? (
            <View style={styles.actionBtn}>
              <Button label="+ Add Subject" variant="secondary" onPress={openAddSubject} />
            </View>
          ) : null}
        </View>
      ) : null}

      {studentsQuery.isPending ? (
        <SkeletonList count={6} label={t('students.loading')} />
      ) : studentsQuery.isError ? (
        <Card>
          <ErrorState error={studentsQuery.error} onRetry={() => void studentsQuery.refetch()} />
        </Card>
      ) : sections.length === 0 ? (
        <EmptyState
          icon="people-outline"
          title={t('students.noneTitle')}
          message={searching ? t('students.noMatch', { query: search }) : t('students.none')}
          actionLabel={searching ? t('students.clearFilter') : canAddStudents ? '+ Add First Student' : undefined}
          onAction={searching ? () => setSearch('') : canAddStudents ? openAddStudent : undefined}
        />
      ) : (
        <View>
          {sections.map((section) => (
            <View key={section.letter}>
              <Animated.View layout={LinearTransition.duration(220)} style={styles.letterRow}>
                <Text style={styles.letter}>{section.letter}</Text>
              </Animated.View>
              {section.students.map((student) => {
                const index = rowIndex++;
                const inactive = student.status && student.status.toLowerCase() !== 'active';
                return (
                  <ListItem
                    key={student.id}
                    index={searching ? undefined : index}
                    title={student.full_name}
                    subtitle={student.admission_no ?? t('students.noAdmission')}
                    right={inactive ? <Badge label={student.status?.replace(/_/g, ' ') ?? ''} tone="neutral" /> : undefined}
                    onPress={() => router.push(`/teacher/(app)/students/${student.id}`)}
                  />
                );
              })}
            </View>
          ))}
          {studentsQuery.hasNextPage ? (
            <Button
              label={t('students.loadMore')}
              variant="secondary"
              loading={studentsQuery.isFetchingNextPage}
              onPress={() => void studentsQuery.fetchNextPage()}
            />
          ) : null}
        </View>
      )}

      {/* Quick Add Student Bottom Sheet */}
      <BottomSheet
        visible={showAddStudent}
        onClose={() => !studentBusy && setShowAddStudent(false)}
        title="Add Student to My Class"
      >
        <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          <View style={styles.sheetBody}>
            {activeTarget ? (
              classTeacherTargets.length === 1 ? (
                <View style={styles.lockedClassPill}>
                  <Text variant="caption" style={styles.lockedClassText}>
                    Class: {activeTarget.className} · Section {activeTarget.sectionName}
                  </Text>
                </View>
              ) : (
                <View style={styles.chipSection}>
                  <Text variant="label">Select Section</Text>
                  <View style={styles.chipRow}>
                    {classTeacherTargets.map((item) => {
                      const key = `${item.classId}:${item.sectionId}`;
                      return (
                        <ChoiceChip
                          key={key}
                          label={`${item.className} ${item.sectionName}`}
                          selected={activeTarget.classId === item.classId && activeTarget.sectionId === item.sectionId}
                          onPress={() => setSelectedTargetKey(key)}
                        />
                      );
                    })}
                  </View>
                </View>
              )
            ) : null}

            {studentBanner ? (
              <View style={styles.successBanner}>
                <Text variant="caption" style={styles.successText}>{studentBanner}</Text>
              </View>
            ) : null}
            {studentError ? (
              <View style={styles.errorBanner}>
                <Text variant="caption" style={styles.errorText}>{studentError}</Text>
              </View>
            ) : null}

            <Input
              label="Student Full Name *"
              value={studentName}
              onChangeText={setStudentName}
              placeholder="e.g. Aarav Sharma"
              autoCapitalize="words"
            />
            <Input
              label="Admission No *"
              value={admissionNo}
              onChangeText={setAdmissionNo}
              placeholder="e.g. ADM-2026-01"
              autoCapitalize="characters"
            />
            <Input
              label="Roll No (optional)"
              value={rollNo}
              onChangeText={setRollNo}
              placeholder="e.g. 1"
              keyboardType="numeric"
            />

            <View style={styles.chipSection}>
              <Text variant="label">Gender</Text>
              <View style={styles.chipRow}>
                {(['male', 'female', 'other'] as const).map((g) => (
                  <ChoiceChip
                    key={g}
                    label={g === 'male' ? 'Boy' : g === 'female' ? 'Girl' : 'Other'}
                    selected={gender === g}
                    onPress={() => setGender(g)}
                  />
                ))}
              </View>
            </View>

            <Input
              label="Parent / Guardian Name (optional)"
              value={guardianName}
              onChangeText={setGuardianName}
              placeholder="e.g. Rajesh Sharma"
              autoCapitalize="words"
            />
            <View style={styles.chipSection}>
              <Text variant="label">Guardian Relation</Text>
              <View style={styles.chipRow}>
                {(['Father', 'Mother', 'Guardian'] as const).map((rel) => (
                  <ChoiceChip
                    key={rel}
                    label={rel}
                    selected={guardianRelation === rel}
                    onPress={() => setGuardianRelation(rel)}
                  />
                ))}
              </View>
            </View>
            <Input
              label="Parent Phone (optional)"
              value={parentPhone}
              onChangeText={setParentPhone}
              placeholder="10-digit mobile number"
              keyboardType="phone-pad"
            />

            <View style={styles.sheetActions}>
              <Button
                label="Save & Add Next"
                loading={studentBusy}
                onPress={() => void handleSaveStudent(true)}
              />
              <Button
                label="Save & Done"
                variant="secondary"
                disabled={studentBusy}
                onPress={() => void handleSaveStudent(false)}
              />
            </View>
          </View>
        </ScrollView>
      </BottomSheet>

      {/* Quick Add Subject Bottom Sheet */}
      <BottomSheet
        visible={showAddSubject}
        onClose={() => !subjectBusy && setShowAddSubject(false)}
        title="Add Subject to My Class"
      >
        <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          <View style={styles.sheetBody}>
            {activeSubjectClass ? (
              classTeacherClasses.length === 1 ? (
                <View style={styles.lockedClassPill}>
                  <Text variant="caption" style={styles.lockedClassText}>
                    Class: {activeSubjectClass.name}
                  </Text>
                </View>
              ) : (
                <View style={styles.chipSection}>
                  <Text variant="label">Select Class</Text>
                  <View style={styles.chipRow}>
                    {classTeacherClasses.map((c) => (
                      <ChoiceChip
                        key={c.id}
                        label={c.name}
                        selected={activeSubjectClass.id === c.id}
                        onPress={() => setSubjectClassId(c.id)}
                      />
                    ))}
                  </View>
                </View>
              )
            ) : null}

            {subjectBanner ? (
              <View style={styles.successBanner}>
                <Text variant="caption" style={styles.successText}>{subjectBanner}</Text>
              </View>
            ) : null}
            {subjectError ? (
              <View style={styles.errorBanner}>
                <Text variant="caption" style={styles.errorText}>{subjectError}</Text>
              </View>
            ) : null}

            <Input
              label="Subject Name *"
              value={subjectName}
              onChangeText={setSubjectName}
              placeholder="e.g. Mathematics"
              autoCapitalize="words"
            />
            <Input
              label="Short Code (optional)"
              value={subjectCode}
              onChangeText={setSubjectCode}
              placeholder="e.g. MATH"
              autoCapitalize="characters"
            />

            <View style={styles.sheetActions}>
              <Button
                label="Save & Add Next"
                loading={subjectBusy}
                onPress={() => void handleSaveSubject(true)}
              />
              <Button
                label="Save & Done"
                variant="secondary"
                disabled={subjectBusy}
                onPress={() => void handleSaveSubject(false)}
              />
            </View>
          </View>
        </ScrollView>
      </BottomSheet>
    </CollapsingScreen>
  );
}

const createStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    letterRow: { paddingHorizontal: spacing.xs, paddingTop: spacing.sm, paddingBottom: spacing.sm },
    letter: { ...fonts.bold, fontSize: 13, letterSpacing: 0.8, color: colors.faint },
    actionRow: {
      flexDirection: 'row',
      gap: spacing.sm,
      marginTop: spacing.xs,
    },
    actionBtn: {
      flex: 1,
    },
    sheetBody: {
      gap: spacing.md,
      paddingBottom: spacing.lg,
    },
    lockedClassPill: {
      backgroundColor: colors.bg,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: radius.md,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm,
    },
    lockedClassText: {
      ...fonts.bold,
      color: colors.ink,
    },
    chipSection: {
      gap: spacing.xs,
    },
    chipRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: spacing.sm,
    },
    successBanner: {
      backgroundColor: colors.goodBg,
      borderRadius: radius.md,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm,
    },
    successText: {
      ...fonts.bold,
      color: colors.goodFg,
    },
    errorBanner: {
      backgroundColor: colors.badBg,
      borderRadius: radius.md,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm,
    },
    errorText: {
      ...fonts.bold,
      color: colors.badFg,
    },
    sheetActions: {
      gap: spacing.sm,
      marginTop: spacing.xs,
    },
  });

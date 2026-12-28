import { useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import Animated, { LinearTransition } from 'react-native-reanimated';

import { classesApi, studentsApi } from '@teacher/api/services';
import { layoutTransition } from '@teacher/motion/presets';
import type { GuardianSearchRecord, StudentRecord } from '@teacher/api/services/students.service';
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
import { assignedTargets, classTeacherSectionsOf } from '@teacher/features/classes/roles';
import { useInfiniteStudents } from '@teacher/features/students/hooks';
import { studentsContextLabel } from '@teacher/features/students/context';
import { useT } from '@teacher/i18n';
import { useAuthStore } from '@teacher/stores/auth-store';
import { fonts, radius, spacing, useStyles, type Theme } from '@teacher/theme';
import { canUseTeacherFeature } from '@teacher/access';
import { humanizeCode } from '@teacher/utils/format';

type Section = { letter: string; students: StudentRecord[] };
type ClassTeacherTarget = { classId: number; className: string; sectionId: number; sectionName: string };
type GuardianRelation = 'Father' | 'Mother' | 'Guardian' | 'Other';
type LinkedGuardianChip = { id?: string; name: string; mobile: string; relation: string };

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
  const classesQuery = useClasses();
  const myClasses = classesQuery.data ?? [];
  const myTargets = assignedTargets(myClasses);
  const assignedClass =
    classFilter !== undefined &&
    myTargets.some((target) => target.classId === classFilter.classId && (sectionFilter === undefined || target.sectionId === null || target.sectionId === sectionFilter));
  const classKnown = classesQuery.data !== undefined;
  // "Class 1 A" context from canonical targets; null (fail closed) when the
  // requested class/section is not assigned to her.
  const contextLabel = studentsContextLabel(myTargets, classFilter?.classId ?? null, sectionFilter ?? null);
  // Students are shown for assigned classes only: no class chosen means
  // pick one of my classes, never the whole school list.
  const studentsQuery = useInfiniteStudents(
    { classId: classFilter?.classId, sectionId: sectionFilter, search: serverSearch || undefined },
    assignedClass,
  );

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

  const canAddStudents = canUseTeacherFeature(user, 'addStudent') && classTeacherTargets.length > 0;
  const canAddSubjects = canUseTeacherFeature(user, 'addSubject') && classTeacherClasses.length > 0;

  // Step 1 (Student Admission & Enrollment) + Step 2 (Guardian Register / Link Existing) — mirrors Admin Panel
  const [showAddStudent, setShowAddStudent] = useState(false);
  const [wizardStep, setWizardStep] = useState<'student' | 'guardian'>('student');
  const [createdStudent, setCreatedStudent] = useState<{ id: number; name: string; admissionNo: string | null; rollNumber: number | null; label: string } | null>(null);
  const [nextAdmissionPreview, setNextAdmissionPreview] = useState<string | null>(null);
  const [selectedTargetKey, setSelectedTargetKey] = useState<string>('');
  const [studentName, setStudentName] = useState('');
  const [gender, setGender] = useState<'male' | 'female' | 'other'>('male');
  const [studentBusy, setStudentBusy] = useState(false);
  const [studentError, setStudentError] = useState<string | null>(null);
  const [studentBanner, setStudentBanner] = useState<string | null>(null);

  // Step 2: Guardian Setup (Register New vs Link Existing)
  const [guardianMode, setGuardianMode] = useState<'register' | 'link'>('register');
  const [guardianName, setGuardianName] = useState('');
  const [guardianMobile, setGuardianMobile] = useState('');
  const [guardianEmail, setGuardianEmail] = useState('');
  const [guardianRelation, setGuardianRelation] = useState<GuardianRelation>('Father');
  const [guardianSearch, setGuardianSearch] = useState('');
  const [guardianResults, setGuardianResults] = useState<GuardianSearchRecord[]>([]);
  const [guardianSearching, setGuardianSearching] = useState(false);
  const [guardianBusy, setGuardianBusy] = useState(false);
  const [linkedGuardians, setLinkedGuardians] = useState<LinkedGuardianChip[]>([]);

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

  // Debounced search for existing guardians (Step 2 -> Link Existing)
  useEffect(() => {
    if (!showAddStudent || wizardStep !== 'guardian' || guardianMode !== 'link') return;
    const q = guardianSearch.trim();
    if (q.length < 2) {
      setGuardianResults([]);
      setGuardianSearching(false);
      return;
    }
    let cancelled = false;
    setGuardianSearching(true);
    const timer = setTimeout(() => {
      studentsApi
        .searchGuardians(q)
        .then((rows) => {
          if (!cancelled) setGuardianResults(rows);
        })
        .catch(() => {
          if (!cancelled) setGuardianResults([]);
        })
        .finally(() => {
          if (!cancelled) setGuardianSearching(false);
        });
    }, 300);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [showAddStudent, wizardStep, guardianMode, guardianSearch]);

  const loadNextAdmissionPreview = () => {
    studentsApi
      .nextAdmissionNumber()
      .then((res) => setNextAdmissionPreview(res?.nextValue ?? null))
      .catch(() => setNextAdmissionPreview(null));
  };

  const resetStudentWizard = () => {
    setWizardStep('student');
    setCreatedStudent(null);
    setStudentName('');
    setGender('male');
    setGuardianMode('register');
    setGuardianName('');
    setGuardianMobile('');
    setGuardianEmail('');
    setGuardianRelation('Father');
    setGuardianSearch('');
    setGuardianResults([]);
    setLinkedGuardians([]);
    setStudentError(null);
    setStudentBanner(null);
    loadNextAdmissionPreview();
  };

  const openAddStudent = () => {
    resetStudentWizard();
    setShowAddStudent(true);
  };

  const openAddSubject = () => {
    setSubjectError(null);
    setSubjectBanner(null);
    setShowAddSubject(true);
  };

  const handleCreateStudentStep = async () => {
    if (!activeTarget) return;
    const name = studentName.trim();
    if (!name) {
      setStudentError('Please enter student full name.');
      return;
    }
    setStudentBusy(true);
    setStudentError(null);
    setStudentBanner(null);
    try {
      const created = await studentsApi.create({
        full_name: name,
        class_id: activeTarget.classId,
        section_id: activeTarget.sectionId,
        gender,
      });
      await queryClient.invalidateQueries({ queryKey: queryKeys.classes.all });
      await studentsQuery.refetch();
      if (created?.id) {
        const admNo = created.admission_no ?? null;
        const roll = created.roll_number ?? null;
        setCreatedStudent({
          id: Number(created.id),
          name,
          admissionNo: admNo,
          rollNumber: roll,
          label: `${activeTarget.className} · Section ${activeTarget.sectionName}`,
        });
        setWizardStep('guardian');
        const assignedBits = [admNo, roll != null ? `Roll #${roll}` : null].filter(Boolean).join(' · ');
        setStudentBanner(`Admitted ${name}${assignedBits ? ` (${assignedBits})` : ''}. Now register or link a guardian.`);
      } else {
        setShowAddStudent(false);
      }
    } catch (err: any) {
      setStudentError(err?.message || 'Could not add student. Please try again.');
    } finally {
      setStudentBusy(false);
    }
  };

  const handleRegisterNewGuardian = async () => {
    if (!createdStudent) return;
    const name = guardianName.trim();
    const mobile = guardianMobile.trim();
    if (!name || !mobile) {
      setStudentError('Guardian full name and mobile number are required.');
      return;
    }
    setGuardianBusy(true);
    setStudentError(null);
    setStudentBanner(null);
    try {
      const res = await studentsApi.createGuardian({
        name,
        mobile,
        email: guardianEmail.trim() || undefined,
        relation: guardianRelation,
        linked_student_ids: [{ student_id: createdStudent.id, relation: guardianRelation }],
      });
      setLinkedGuardians((prev) => [
        ...prev,
        { id: res?.id ? String(res.id) : undefined, name, mobile, relation: guardianRelation },
      ]);
      setGuardianName('');
      setGuardianMobile('');
      setGuardianEmail('');
      setStudentBanner(`Registered & linked ${name} (${guardianRelation}) to ${createdStudent.name}.`);
      await studentsQuery.refetch();
    } catch (err: any) {
      setStudentError(err?.message || 'Could not register guardian. If this parent already exists, use "Link Existing".');
    } finally {
      setGuardianBusy(false);
    }
  };

  const handleLinkExistingGuardian = async (g: GuardianSearchRecord) => {
    if (!createdStudent) return;
    setGuardianBusy(true);
    setStudentError(null);
    setStudentBanner(null);
    try {
      await studentsApi.linkGuardianStudent(g.id, {
        student_id: createdStudent.id,
        relation: guardianRelation,
      });
      setLinkedGuardians((prev) => [...prev, { id: g.id, name: g.name, mobile: g.mobile, relation: guardianRelation }]);
      setStudentBanner(`Linked ${g.name} (${guardianRelation}) to ${createdStudent.name}.`);
      await studentsQuery.refetch();
    } catch (err: any) {
      setStudentError(err?.message || 'Could not link guardian.');
    } finally {
      setGuardianBusy(false);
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

  if (!classFilter || (classKnown && !assignedClass)) {
    return (
      <CollapsingScreen
        title={t('students.title')}
        leading={
          classFilter ? (
            <BackButton
              onBack={() =>
                router.canGoBack() ? router.back() : router.replace('/teacher/(app)/(tabs)')
              }
            />
          ) : undefined
        }
        refreshing={classesQuery.isRefetching}
        onRefresh={() => void classesQuery.refetch()}
      >
        {classesQuery.isPending ? (
          <SkeletonList count={4} label={t('students.loading')} />
        ) : classesQuery.isError ? (
          <Card>
            <ErrorState error={classesQuery.error} onRetry={() => void classesQuery.refetch()} />
          </Card>
        ) : myTargets.length === 0 ? (
          <EmptyState
            icon="people-outline"
            title={t('students.notAssignedTitle')}
            message={t('students.notAssignedMessage')}
          />
        ) : (
          <>
            <Text variant="title">
              {classFilter ? t('students.notAssignedTitle') : t('students.pickClassTitle')}
            </Text>
            <Text variant="caption">
              {classFilter ? t('students.notAssignedMessage') : t('students.pickClassMessage')}
            </Text>
            {myTargets.map((target, index) => (
              <ListItem
                key={target.key}
                index={index}
                title={target.label}
                subtitle={target.isClassTeacher ? 'Class teacher' : 'Subject teacher'}
                onPress={() =>
                  router.push({
                    pathname: '/teacher/(app)/(tabs)/students',
                    params: {
                      classId: String(target.classId),
                      ...(target.sectionId !== null ? { sectionId: String(target.sectionId) } : {}),
                    },
                  })
                }
              />
            ))}
          </>
        )}
      </CollapsingScreen>
    );
  }

  return (
    <CollapsingScreen
      title={t('students.title')}
      subtitle={contextLabel ?? undefined}
      leading={
        <BackButton
          onBack={() =>
            router.canGoBack() ? router.back() : router.replace('/teacher/(app)/(tabs)')
          }
        />
      }
      refreshing={studentsQuery.isRefetching}
      onRefresh={() => void studentsQuery.refetch()}
    >
      {contextLabel ? (
        <Text variant="title">
          {contextLabel}
        </Text>
      ) : null}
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
              <Animated.View layout={layoutTransition} style={styles.letterRow}>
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
                    right={inactive ? <Badge label={humanizeCode(student.status)} tone="neutral" /> : undefined}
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

      {/* 2-Step Add Student & Guardian Linking Sheet (matches Admin Panel flow) */}
      <BottomSheet
        visible={showAddStudent}
        onClose={() => !studentBusy && !guardianBusy && setShowAddStudent(false)}
        title={wizardStep === 'student' ? 'Step 1 of 2 · Add Student' : 'Step 2 of 2 · Link Guardian'}
      >
        <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          <View style={styles.sheetBody}>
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

            {wizardStep === 'student' ? (
              <>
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

                <View style={styles.lockedClassPill}>
                  <Text variant="caption" style={styles.lockedClassText}>
                    Admission No: {nextAdmissionPreview || 'Auto-assigned'} · Roll No: Auto-assigned
                  </Text>
                </View>

                <Input
                  label="Student Full Name *"
                  value={studentName}
                  onChangeText={setStudentName}
                  placeholder="e.g. Aarav Sharma"
                  autoCapitalize="words"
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

                <View style={styles.sheetActions}>
                  <Button
                    label="Save Student & Link Guardian →"
                    loading={studentBusy}
                    onPress={() => void handleCreateStudentStep()}
                  />
                </View>
              </>
            ) : (
              <>
                {createdStudent ? (
                  <View style={styles.lockedClassPill}>
                    <Text variant="caption" style={styles.lockedClassText}>
                      {createdStudent.name} · {createdStudent.label}
                      {createdStudent.admissionNo ? ` · ${createdStudent.admissionNo}` : ''}
                      {createdStudent.rollNumber != null ? ` · Roll #${createdStudent.rollNumber}` : ''}
                    </Text>
                  </View>
                ) : null}

                {/* Mode Switch: Register New Guardian vs Link Existing Guardian */}
                <View style={styles.chipRow}>
                  <ChoiceChip
                    label="Register New Guardian"
                    selected={guardianMode === 'register'}
                    onPress={() => {
                      setGuardianMode('register');
                      setStudentError(null);
                    }}
                  />
                  <ChoiceChip
                    label="Link Existing Guardian"
                    selected={guardianMode === 'link'}
                    onPress={() => {
                      setGuardianMode('link');
                      setStudentError(null);
                    }}
                  />
                </View>

                <View style={styles.chipSection}>
                  <Text variant="label">Relation</Text>
                  <View style={styles.chipRow}>
                    {(['Father', 'Mother', 'Guardian', 'Other'] as const).map((rel) => (
                      <ChoiceChip
                        key={rel}
                        label={rel}
                        selected={guardianRelation === rel}
                        onPress={() => setGuardianRelation(rel)}
                      />
                    ))}
                  </View>
                </View>

                {guardianMode === 'register' ? (
                  <>
                    <Input
                      label="Guardian Full Name *"
                      value={guardianName}
                      onChangeText={setGuardianName}
                      placeholder="e.g. Rajesh Sharma"
                      autoCapitalize="words"
                    />
                    <Input
                      label="Mobile Number *"
                      value={guardianMobile}
                      onChangeText={setGuardianMobile}
                      placeholder="10-digit mobile number"
                      keyboardType="phone-pad"
                    />
                    <Input
                      label="Email Address (optional)"
                      value={guardianEmail}
                      onChangeText={setGuardianEmail}
                      placeholder="parent@example.com"
                      keyboardType="email-address"
                      autoCapitalize="none"
                    />
                    <Button
                      label="Register & Link Guardian"
                      loading={guardianBusy}
                      onPress={() => void handleRegisterNewGuardian()}
                    />
                  </>
                ) : (
                  <>
                    <Input
                      label="Search Existing Guardian"
                      value={guardianSearch}
                      onChangeText={setGuardianSearch}
                      placeholder="Type at least 2 chars (name or phone)..."
                    />
                    {guardianSearching ? (
                      <Text variant="caption">Searching guardians…</Text>
                    ) : guardianSearch.trim().length >= 2 && guardianResults.length === 0 ? (
                      <Text variant="caption">No matching guardians found. Switch to "Register New Guardian".</Text>
                    ) : (
                      <View style={styles.guardianList}>
                        {guardianResults.map((g) => {
                          const alreadyLinked = linkedGuardians.some((lg) => lg.id === g.id);
                          return (
                            <View key={g.id} style={styles.guardianRow}>
                              <View style={styles.guardianInfo}>
                                <Text variant="label" numberOfLines={1}>{g.name}</Text>
                                <Text variant="caption" numberOfLines={1}>{g.mobile || g.email || 'No phone'}</Text>
                              </View>
                              <View style={styles.guardianLinkBtn}>
                                <Button
                                  label={alreadyLinked ? 'Linked ✓' : 'Link'}
                                  variant="secondary"
                                  disabled={alreadyLinked || guardianBusy}
                                  onPress={() => void handleLinkExistingGuardian(g)}
                                />
                              </View>
                            </View>
                          );
                        })}
                      </View>
                    )}
                  </>
                )}

                {linkedGuardians.length > 0 ? (
                  <View style={styles.linkedBox}>
                    <Text variant="label">Linked Guardians ({linkedGuardians.length})</Text>
                    {linkedGuardians.map((lg, idx) => (
                      <Text key={`${lg.mobile}-${idx}`} variant="caption">
                        ✓ {lg.name} · {lg.mobile} ({lg.relation})
                      </Text>
                    ))}
                  </View>
                ) : null}

                <View style={styles.sheetActions}>
                  <Button
                    label="Add Next Student"
                    variant="secondary"
                    disabled={guardianBusy}
                    onPress={resetStudentWizard}
                  />
                  <Button
                    label={linkedGuardians.length > 0 ? 'Done' : 'Skip Guardian & Done'}
                    variant="secondary"
                    disabled={guardianBusy}
                    onPress={() => setShowAddStudent(false)}
                  />
                </View>
              </>
            )}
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
    guardianList: {
      gap: spacing.sm,
    },
    guardianRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: spacing.sm,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm,
      backgroundColor: colors.bg,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: radius.md,
    },
    guardianInfo: {
      flex: 1,
      gap: 2,
    },
    guardianLinkBtn: {
      minWidth: 84,
    },
    linkedBox: {
      gap: spacing.xs,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm,
      backgroundColor: colors.goodBg,
      borderRadius: radius.md,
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

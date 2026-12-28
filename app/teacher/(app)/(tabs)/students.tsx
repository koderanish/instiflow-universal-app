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
import { canAddStudentAsClassTeacher, canUseTeacherFeature } from '@teacher/access';
import { FieldInput } from '@teacher/components/form/field-input';
import {
  normalizeBulkEndpointResult,
  normalizeStudentName,
  parseBulkStudents,
  planBulkStudents,
  type BulkCreateOutcome,
} from '@teacher/features/students/bulk-paste';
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

  // Add Student is class-teacher scope only: viewing a subject-only section
  // (e.g. Class 1B) never shows it, even when she is class teacher elsewhere.
  // The chooser is likewise limited to the class/section on screen.
  const classFilterId = classFilter?.classId;
  const scopedTargets = useMemo(
    () =>
      classTeacherTargets.filter(
        (item) =>
          (classFilterId === undefined || item.classId === classFilterId) &&
          (sectionFilter === undefined || item.sectionId === sectionFilter),
      ),
    [classTeacherTargets, classFilterId, sectionFilter],
  );
  const canAddStudents = canAddStudentAsClassTeacher(user, scopedTargets.length > 0);
  const canAddSubjects = canUseTeacherFeature(user, 'addSubject') && classFilter !== undefined && classTeacherClasses.some((c) => c.id === classFilter.classId);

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

  // Paste-list mode inside the same sheet: preview first, then save one by one.
  const [addMode, setAddMode] = useState<'single' | 'bulk'>('single');
  const [bulkText, setBulkText] = useState('');
  const [bulkRosterNames, setBulkRosterNames] = useState<string[] | null>(null);
  const [bulkRosterIds, setBulkRosterIds] = useState<number[]>([]);
  const [bulkRosterError, setBulkRosterError] = useState<string | null>(null);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [bulkProgress, setBulkProgress] = useState<string | null>(null);
  const [bulkOutcomes, setBulkOutcomes] = useState<BulkCreateOutcome[] | null>(null);

  // Step 2: Guardian Setup (Register New vs Link Existing)
  const [guardianMode, setGuardianMode] = useState<'register' | 'link'>('register');
  const [guardianName, setGuardianName] = useState('');
  const [guardianMobile, setGuardianMobile] = useState('');
  const [guardianEmail, setGuardianEmail] = useState('');
  const [guardianRelation, setGuardianRelation] = useState<GuardianRelation>('Father');
  const [guardianSearch, setGuardianSearch] = useState('');
  const [guardianResults, setGuardianResults] = useState<GuardianSearchRecord[]>([]);
  const [guardianSearching, setGuardianSearching] = useState(false);
  const [guardianSearchError, setGuardianSearchError] = useState(false);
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
    if (!scopedTargets.length) return null;
    if (selectedTargetKey) {
      const hit = scopedTargets.find((x) => `${x.classId}:${x.sectionId}` === selectedTargetKey);
      if (hit) return hit;
    }
    return scopedTargets[0];
  }, [scopedTargets, selectedTargetKey]);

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
      setGuardianSearchError(false);
      return;
    }
    let cancelled = false;
    setGuardianSearching(true);
    const timer = setTimeout(() => {
      studentsApi
        .searchGuardians(q)
        .then((rows) => {
          if (!cancelled) {
            setGuardianResults(rows);
            setGuardianSearchError(false);
          }
        })
        .catch(() => {
          if (!cancelled) {
            setGuardianResults([]);
            setGuardianSearchError(true);
          }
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

  // Bulk dedupe needs the whole target-section roster, not the loaded list
  // pages. Save stays blocked until it loads, so duplicates cannot slip in.
  const activeTargetClassId = activeTarget?.classId;
  const activeTargetSectionId = activeTarget?.sectionId;
  useEffect(() => {
    if (!showAddStudent || addMode !== 'bulk' || activeTargetClassId === undefined || activeTargetSectionId === undefined) return;
    let cancelled = false;
    setBulkRosterNames(null);
    setBulkRosterIds([]);
    setBulkRosterError(null);
    studentsApi
      .list({ classId: activeTargetClassId, sectionId: activeTargetSectionId, limit: 500 })
      .then((rows) => {
        if (!cancelled) {
          setBulkRosterNames(rows.map((row) => row.full_name));
          setBulkRosterIds(rows.map((row) => row.id));
        }
      })
      .catch(() => {
        if (!cancelled) setBulkRosterError('Could not load the class list. Check connection and reopen.');
      });
    return () => {
      cancelled = true;
    };
  }, [showAddStudent, addMode, activeTargetClassId, activeTargetSectionId]);

  const bulkPlan = useMemo(
    () => planBulkStudents(parseBulkStudents(bulkText), bulkRosterNames ?? []),
    [bulkText, bulkRosterNames],
  );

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
    setBulkText('');
    setBulkOutcomes(null);
    setBulkProgress(null);
    loadNextAdmissionPreview();
  };

  const openAddStudent = () => {
    resetStudentWizard();
    setAddMode('single');
    setShowAddStudent(true);
  };

  const handleBulkSave = async () => {
    if (!activeTarget || bulkBusy || bulkRosterNames === null || bulkPlan.ready.length === 0) return;
    const ready = bulkPlan.ready;
    setBulkBusy(true);
    setBulkOutcomes(null);
    setStudentError(null);
    setBulkProgress(`Adding ${ready.length} students…`);
    try {
      // One bulk call (max 100, no fees). Preview dedupe already ran; the
      // server still reports its own added/skipped/failed per student.
      const result = normalizeBulkEndpointResult(
        await studentsApi.createBulk(
          activeTarget.sectionId,
          ready.map((row) => ({ full_name: row.name })),
        ),
      );
      const byName = (entries: { name: string; reason: string | null }[]) => {
        const map = new Map<string, string | null>();
        for (const entry of entries) map.set(normalizeStudentName(entry.name), entry.reason);
        return map;
      };
      const skippedByName = byName(result.skipped);
      const failedByName = byName(result.failed);
      const addedNames = result.addedNames
        ? new Set(result.addedNames.map(normalizeStudentName))
        : null;
      const reconciles =
        result.addedCount + result.skipped.length + result.failed.length === ready.length;

      // Fresh roster: ids of the newly added, for parent linking below.
      let freshRows: StudentRecord[] = [];
      try {
        freshRows = await studentsApi.list({
          classId: activeTarget.classId,
          sectionId: activeTarget.sectionId,
          limit: 500,
        });
      } catch {
        freshRows = [];
      }
      const knownIds = new Set(bulkRosterIds);
      const newIdByName = new Map<string, number[]>();
      for (const row of freshRows) {
        if (knownIds.has(row.id)) continue;
        const key = normalizeStudentName(row.full_name);
        newIdByName.set(key, [...(newIdByName.get(key) ?? []), row.id]);
      }

      const outcomes: BulkCreateOutcome[] = [];
      for (const row of ready) {
        const key = normalizeStudentName(row.name);
        const base: BulkCreateOutcome = {
          row,
          studentId: null,
          guardianLinked: false,
          guardianPending: false,
          error: null,
          skippedReason: null,
        };
        if (failedByName.has(key)) {
          outcomes.push({ ...base, error: failedByName.get(key) ?? 'Could not add this student.' });
          continue;
        }
        if (skippedByName.has(key)) {
          outcomes.push({ ...base, skippedReason: skippedByName.get(key) ?? 'Already in class' });
          continue;
        }
        const wasAdded = addedNames ? addedNames.has(key) : reconciles;
        if (!wasAdded) {
          outcomes.push({ ...base, error: 'Not confirmed by server. Check the class list.' });
          continue;
        }
        const studentId = newIdByName.get(key)?.shift() ?? null;
        const outcome: BulkCreateOutcome = { ...base, studentId };
        if (row.mobile) {
          // Sibling reuse: link the existing parent for this mobile. No
          // match means guardian is added later from the student — we never
          // invent a parent account without a guardian name.
          try {
            const guardians = await studentsApi.searchGuardians(row.mobile);
            const hit = guardians.find((g) =>
              (g.mobile ?? '').replace(/\D/g, '').endsWith(row.mobile as string),
            );
            if (hit && studentId !== null) {
              await studentsApi.linkGuardianStudent(hit.id, {
                student_id: studentId,
                relation: 'Guardian',
              });
              outcome.guardianLinked = true;
            } else {
              outcome.guardianPending = true;
            }
          } catch {
            outcome.guardianPending = true;
          }
        }
        outcomes.push(outcome);
      }
      setBulkOutcomes(outcomes);
      setBulkProgress(null);
      if (freshRows.length > 0) {
        setBulkRosterNames(freshRows.map((row) => row.full_name));
        setBulkRosterIds(freshRows.map((row) => row.id));
      }
      await queryClient.invalidateQueries({ queryKey: queryKeys.classes.all });
      await studentsQuery.refetch();
    } catch (err: any) {
      setBulkProgress(null);
      setStudentError('Could not add students. Please try again.');
    } finally {
      setBulkBusy(false);
    }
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
      setStudentError('Could not add student. Please try again.');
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
      setStudentError('Could not register guardian. If this parent already exists, use "Link Existing".');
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
      setStudentError('Could not link guardian. Please try again.');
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
      setSubjectError('Could not add subject. It may already exist in this class.');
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
        onClose={() => !studentBusy && !guardianBusy && !bulkBusy && setShowAddStudent(false)}
        title={wizardStep !== 'student' ? 'Step 2 of 2 · Link Guardian' : addMode === 'bulk' ? 'Add Students · Paste List' : 'Step 1 of 2 · Add Student'}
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
                  scopedTargets.length === 1 ? (
                    <View style={styles.lockedClassPill}>
                      <Text variant="caption" style={styles.lockedClassText}>
                        Class: {activeTarget.className} · Section {activeTarget.sectionName}
                      </Text>
                    </View>
                  ) : (
                    <View style={styles.chipSection}>
                      <Text variant="label">Select Section</Text>
                      <View style={styles.chipRow}>
                        {scopedTargets.map((item) => {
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

                <View style={styles.chipRow}>
                  <ChoiceChip
                    label="One Student"
                    selected={addMode === 'single'}
                    onPress={() => setAddMode('single')}
                  />
                  <ChoiceChip
                    label="Paste List"
                    selected={addMode === 'bulk'}
                    onPress={() => setAddMode('bulk')}
                  />
                </View>

                {addMode === 'bulk' ? (
                  <>
                    <FieldInput
                      label="Student names, one per line"
                      value={bulkText}
                      onChangeText={(text) => {
                        setBulkText(text);
                        setBulkOutcomes(null);
                      }}
                      placeholder={'Aarav Sharma, 9876543210\nPriya Verma'}
                      multiline
                      minHeight={140}
                    />
                    <Text variant="caption">
                      Parent mobile is optional. If that parent already exists, the student is
                      linked to them.
                    </Text>
                    {bulkRosterError ? (
                      <View style={styles.errorBanner}>
                        <Text variant="caption" style={styles.errorText}>{bulkRosterError}</Text>
                      </View>
                    ) : bulkRosterNames === null ? (
                      <Text variant="caption">Loading class list…</Text>
                    ) : bulkPlan.rows.length > 0 ? (
                      <>
                        <Text variant="label">
                          {bulkPlan.ready.length} to add · {bulkPlan.skipped.length} skipped
                        </Text>
                        <View style={styles.guardianList}>
                          {bulkPlan.rows.map((row, index) => (
                            <View key={`${row.raw}-${index}`} style={styles.guardianRow}>
                              <View style={styles.guardianInfo}>
                                <Text variant="label" numberOfLines={1}>
                                  {row.name || row.raw}
                                </Text>
                                <Text variant="caption" numberOfLines={1}>
                                  {row.mobile ? `Parent: ${row.mobile}` : 'No parent mobile'}
                                </Text>
                              </View>
                              <Badge
                                label={
                                  row.status === 'ready'
                                    ? 'New'
                                    : row.status === 'duplicate'
                                      ? 'Repeated'
                                      : row.status === 'already-in-class'
                                        ? 'In class'
                                        : row.status === 'over-limit'
                                          ? 'Over limit'
                                          : row.issue === 'bad-mobile'
                                            ? 'Check mobile'
                                            : 'Check name'
                                }
                                tone={row.status === 'ready' ? 'success' : 'neutral'}
                              />
                            </View>
                          ))}
                        </View>
                      </>
                    ) : null}
                    {bulkProgress ? <Text variant="caption">{bulkProgress}</Text> : null}
                    {bulkOutcomes ? (
                      <View style={styles.linkedBox}>
                        <Text variant="label">
                          Added{' '}
                          {bulkOutcomes.filter((o) => o.error === null && !o.skippedReason).length}{' '}
                          · Failed {bulkOutcomes.filter((o) => o.error !== null).length} · Skipped{' '}
                          {bulkPlan.skipped.length +
                            bulkOutcomes.filter((o) => o.skippedReason).length}
                        </Text>
                        {bulkOutcomes.map((outcome, index) => (
                          <Text key={`${outcome.row.name}-${index}`} variant="caption">
                            {outcome.error
                              ? `✗ ${outcome.row.name} — ${outcome.error}`
                              : outcome.skippedReason
                                ? `– ${outcome.row.name} — ${outcome.skippedReason}`
                                : `✓ ${outcome.row.name}${
                                  outcome.guardianLinked
                                    ? ' · parent linked'
                                    : outcome.guardianPending
                                      ? ' · add guardian later'
                                      : ''
                                }`}
                          </Text>
                        ))}
                      </View>
                    ) : null}
                    <View style={styles.sheetActions}>
                      <Button
                        label={
                          bulkPlan.ready.length > 0
                            ? `Add ${bulkPlan.ready.length} Student${bulkPlan.ready.length === 1 ? '' : 's'}`
                            : 'Add Students'
                        }
                        loading={bulkBusy}
                        disabled={bulkBusy || bulkRosterNames === null || bulkPlan.ready.length === 0}
                        onPress={() => void handleBulkSave()}
                      />
                      {bulkOutcomes ? (
                        <Button
                          label="Done"
                          variant="secondary"
                          disabled={bulkBusy}
                          onPress={() => setShowAddStudent(false)}
                        />
                      ) : null}
                    </View>
                  </>
                ) : (
                  <>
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
                )}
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
                    ) : guardianSearchError ? (
                      <Text variant="caption">Could not search guardians. Check connection and try again.</Text>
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

import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { LinearTransition } from 'react-native-reanimated';

import { CollapsingScreen } from '@teacher/components/collapsing-screen';
import { Badge, BackButton, Button, Card, EmptyState, ErrorState, ListItem, SearchInput, SkeletonList, Text } from '@teacher/components/ui';
import { useInfiniteStudents } from '@teacher/features/students/hooks';
import { useT } from '@teacher/i18n';
import { fonts, spacing, useStyles, type Theme } from '@teacher/theme';
import type { StudentRecord } from '@teacher/api/services/students.service';

type Section = { letter: string; students: StudentRecord[] };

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
          actionLabel={searching ? t('students.clearFilter') : undefined}
          onAction={searching ? () => setSearch('') : undefined}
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
    </CollapsingScreen>
  );
}

const createStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    letterRow: { paddingHorizontal: spacing.xs, paddingTop: spacing.sm, paddingBottom: spacing.sm },
    letter: { ...fonts.bold, fontSize: 13, letterSpacing: 0.8, color: colors.faint },
  });

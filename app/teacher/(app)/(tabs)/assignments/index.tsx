import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { LinearTransition } from 'react-native-reanimated';

import { CollapsingScreen } from '@teacher/components/collapsing-screen';
import { layoutTransition } from '@teacher/motion/presets';
import { IconTile } from '@teacher/components/icon-tile';
import { BackButton, Badge, EmptyState, ErrorState, ListItem, SearchInput, SkeletonList, Text } from '@teacher/components/ui';
import { ChoiceChip } from '@teacher/components/ui/choice-chip';
import { useAssignments } from '@teacher/features/assignments/hooks';
import { useLocale, useT, type TFunction, type TKey } from '@teacher/i18n';
import { PressableScale } from '@teacher/motion/pressable-scale';
import { fonts, radius, spacing, useStyles, useTheme, type Theme } from '@teacher/theme';
import type { Assignment } from '@teacher/types/models';
import { todayIST } from '@teacher/utils/date-ist';

type Group = 'soon' | 'later' | 'past';
const GROUP_LABEL: Record<Group, TKey> = {
  soon: 'assignments.group.soon',
  later: 'assignments.group.later',
  past: 'assignments.group.past',
};

/** Anything due within this many days counts as "due soon". */
const SOON_DAYS = 7;
/** Searching only helps once the list is long enough to scroll. */
const SEARCH_FROM = 8;
const DAY_MS = 24 * 60 * 60 * 1000;

/** Parses a YYYY-MM-DD prefix as a local calendar day (no timezone shift). */
function dueDay(value: string | null): number | null {
  const match = value ? /^(\d{4})-(\d{2})-(\d{2})/.exec(value) : null;
  if (!match) return null;
  return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3])).getTime();
}

/** Today's IST school day, as the same local-calendar timestamp `dueDay` produces. */
function startOfToday(): number {
  return dueDay(todayIST()) ?? 0;
}

function groupOf(assignment: Assignment, today: number): Group {
  const day = dueDay(assignment.due_date);
  if (assignment.status === 'closed') return 'past';
  if (day === null) return 'later';
  if (day < today) return 'past';
  return day - today <= SOON_DAYS * DAY_MS ? 'soon' : 'later';
}

function formatDue(date: string | null, locale: string, t: TFunction): string {
  if (!date) return t('assignments.noDue');
  const parsed = new Date(date);
  if (Number.isNaN(parsed.getTime())) return date;
  return t('assignments.due', {
    date: parsed.toLocaleDateString(locale === 'hi' ? 'hi-IN' : 'en-IN', { day: 'numeric', month: 'short' }),
  });
}

/** Homework list, grouped Due soon / Later / Past. Pass `classId` to see a single class. */
export default function AssignmentsScreen() {
  const router = useRouter();
  const t = useT();
  const locale = useLocale();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const params = useLocalSearchParams<{ classId?: string; sectionId?: string }>();
  const classFilter = params.classId ?? null;
  const sectionFilter = params.sectionId ?? null;
  const assignmentsQuery = useAssignments();
  const [search, setSearch] = useState('');
  const [view, setView] = useState<'upcoming' | 'history'>('upcoming');

  const all = assignmentsQuery.data;
  const scoped = useMemo(() => (all ?? []).filter((a) => classFilter === null || String(a.class_id) === classFilter), [all, classFilter]);
  const searching = search.trim().length > 0;

  const sections = useMemo(() => {
    const term = search.trim().toLowerCase();
    const today = startOfToday();
    const matches = scoped.filter((a) => !term || [a.title, a.class_name, a.subject_name ?? ''].some((v) => v.toLowerCase().includes(term)));
    const byDue = (a: Assignment, b: Assignment) => (dueDay(a.due_date) ?? Infinity) - (dueDay(b.due_date) ?? Infinity);
    const wanted: Group[] = view === 'history' ? ['past'] : ['soon', 'later'];
    return wanted
      .map((group) => {
        const items = matches.filter((a) => groupOf(a, today) === group).sort(byDue);
        return { group, items: group === 'past' ? items.reverse() : items };
      })
      .filter((section) => section.items.length > 0);
  }, [scoped, search, view]);

  const goCreate = () => {
    if (classFilter)
      router.push({
        pathname: '/teacher/(app)/assignments/create',
        params: { classId: classFilter, ...(sectionFilter ? { sectionId: sectionFilter } : {}) },
      });
    else router.push('/teacher/(app)/assignments/create');
  };
  const hasItems = scoped.length > 0;

  const addButton = hasItems ? (
    <PressableScale onPress={goCreate} accessibilityRole="button" accessibilityLabel={t('assignments.create')} style={styles.addButton}>
      <Ionicons name="add" size={24} color={colors.onAccent} />
    </PressableScale>
  ) : undefined;

  let rowIndex = 0;
  const today = startOfToday();
  const upcomingCount = scoped.filter((a) => groupOf(a, today) !== 'past').length;
  const historyCount = scoped.length - upcomingCount;

  return (
    <CollapsingScreen
      title={t('assignments.title')}
      leading={<BackButton onBack={() => (router.canGoBack() ? router.back() : router.replace('/teacher/(app)/(tabs)'))} />}
      trailing={addButton}
      refreshing={assignmentsQuery.isRefetching}
      onRefresh={() => void assignmentsQuery.refetch()}
    >
      <View style={styles.viewRow}>
        <ChoiceChip
          label={assignmentsQuery.data ? `${t('assignments.view.upcoming')} ${upcomingCount}` : t('assignments.view.upcoming')}
          selected={view === 'upcoming'}
          onPress={() => setView('upcoming')}
        />
        <ChoiceChip
          label={assignmentsQuery.data ? `${t('assignments.view.history')} ${historyCount}` : t('assignments.view.history')}
          selected={view === 'history'}
          onPress={() => setView('history')}
        />
      </View>
      {scoped.length >= SEARCH_FROM || searching ? (
        <SearchInput value={search} onChangeText={setSearch} placeholder={t('assignments.searchPlaceholder')} />
      ) : null}

      {assignmentsQuery.isPending ? (
        <SkeletonList count={4} />
      ) : assignmentsQuery.isError ? (
        <ErrorState error={assignmentsQuery.error} onRetry={() => void assignmentsQuery.refetch()} />
      ) : sections.length === 0 ? (
        searching ? (
          <EmptyState icon="search" title={t('assignments.empty.searchTitle')} message={t('assignments.empty.searchMessage')} actionLabel={t('students.clearFilter')} onAction={() => setSearch('')} />
        ) : view === 'history' ? (
          <EmptyState
            icon="time-outline"
            title={t('assignments.history.empty')}
            message={t('assignments.history.emptyHint')}
          />
        ) : (
          <EmptyState
            icon="document-text-outline"
            title={t('assignments.empty.title')}
            message={t('assignments.empty.hint')}
            actionLabel={t('assignments.create')}
            onAction={goCreate}
          />
        )
      ) : (
        <View style={styles.sections}>
          {sections.map(({ group, items }) => (
            <View key={group}>
              <Animated.View layout={layoutTransition} style={styles.groupRow}>
                <Text style={styles.groupLabel}>{t(GROUP_LABEL[group])}</Text>
              </Animated.View>
              {items.map((a) => {
                const index = rowIndex++;
                return (
                  <ListItem
                    key={String(a.id)}
                    index={searching ? undefined : index}
                    left={<IconTile icon="document-text" tone="neutral" size={44} />}
                    title={a.title}
                    subtitle={`${a.class_name} · ${formatDue(a.due_date, locale, t)}`}
                    right={<StatusChip assignment={a} group={groupOf(a, today)} />}
                    showChevron={false}
                    onPress={() => router.push({ pathname: '/teacher/(app)/assignments/details', params: { id: String(a.id) } } as never)}
                  />
                );
              })}
            </View>
          ))}
        </View>
      )}
    </CollapsingScreen>
  );
}

function StatusChip({ assignment, group }: { assignment: Assignment; group: Group }) {
  const t = useT();
  if (assignment.status === 'draft') return <Badge label={t('assignments.status.draft')} tone="warning" />;
  if (assignment.status === 'closed') return <Badge label={t('assignments.status.closed')} tone="neutral" />;
  if (group === 'past') return <Badge label={t('assignments.status.overdue')} tone="danger" />;
  if (assignment.total_students <= 0) return null;
  return <Badge label={`${assignment.submitted_count}/${assignment.total_students}`} tone="neutral" />;
}

const createStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    addButton: {
      width: 44,
      height: 44,
      borderRadius: radius.full,
      backgroundColor: colors.accent,
      alignItems: 'center',
      justifyContent: 'center',
    },
    sections: { gap: spacing.sm },
    viewRow: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
    groupRow: { paddingHorizontal: spacing.xs, paddingBottom: spacing.sm },
    groupLabel: { ...fonts.bold, fontSize: 13, letterSpacing: 0.8, color: colors.faint, textTransform: 'uppercase' },
  });

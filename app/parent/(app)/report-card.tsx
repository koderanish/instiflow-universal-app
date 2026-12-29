import { useState } from 'react';
import { useLocalSearchParams } from 'expo-router';
import { Pressable, ScrollView, Share, StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { BackButton } from '@parent/components/learn/back-button';
import { ChildGate } from '@parent/components/child-gate';
import { CollapsingScreen } from '@parent/components/collapsing-screen';
import { usePullRefresh } from '@parent/components/learn/hooks';
import { HeroSurface, LearnSectionTitle } from '@parent/components/learn/learn-parts';
import { PercentHero } from '@parent/components/learn/percent-hero';
import { AppText, Card, EmptyState, ErrorState, ListCard, Loading, PrimaryButton } from '@parent/components/ui';
import { SchoolMark } from '@parent/components/account/brand';
import { useSchool } from '@parent/branding';
import { useChildren, useResults } from '@parent/features/parent/hooks';
import { useLocale, useT } from '@parent/i18n';
import { friendlyError } from '@parent/lib/errors';
import { dayMonth, firstName } from '@parent/lib/format';
import { formatMarks, marksSummary, percentLabel, reportCardText, resultBadge, resultPercent, selectedResult } from '@parent/lib/results';
import { successHaptic } from '@parent/motion/haptics';
import { CountUp } from '@parent/motion/count-up';
import { enterFade, enterRise } from '@parent/motion/presets';
import { Reveal } from '@parent/motion/reveal';
import { fonts, useStyles, useTheme, type Theme } from '@parent/theme';
import type { ExamResult, ParentChild, SubjectResult } from '@parent/types/parent';

const marksOutOf = (marks: number | null, max: number | null): string =>
  marks === null ? '—' : max !== null ? `${formatMarks(marks)} / ${formatMarks(max)}` : formatMarks(marks);

function SubjectRow({ subject, index, showDate }: { subject: SubjectResult; index: number; showDate: boolean }) {
  const t = useT();
  const locale = useLocale();
  // Two papers of one subject get their date so they do not look like a duplicate.
  const paperDate = showDate ? dayMonth(subject.date, locale) : null;
  const styles = useStyles(createStyles);
  const label = paperDate ? `${subject.name} · ${paperDate}` : subject.name;
  const marksText = `${label}, ${marksOutOf(subject.marks, subject.maxMarks)}`;
  const spoken = subject.grade ? t('learn.reportCard.spokenGrade', { text: marksText, grade: subject.grade }) : marksText;
  return (
    <Animated.View entering={enterRise(index)} accessible accessibilityLabel={spoken} style={[styles.row, styles.rowDivider]}>
      <View style={{ flex: 1 }}>
        <AppText numberOfLines={1} ellipsizeMode="tail" style={{ fontFamily: fonts.semibold, fontSize: 16 }}>
          {subject.name}
        </AppText>
        {paperDate ? (
          <AppText variant="caption" style={{ fontSize: 13, marginTop: 2 }}>
            {paperDate}
          </AppText>
        ) : null}
        {subject.remarks ? (
          <AppText variant="caption" style={{ fontSize: 13, marginTop: 2 }}>
            {subject.remarks}
          </AppText>
        ) : null}
      </View>
      <AppText variant="caption" tabular style={styles.marksCol}>
        {marksOutOf(subject.marks, subject.maxMarks)}
      </AppText>
      <AppText style={styles.gradeCol}>{subject.grade ?? '—'}</AppText>
    </Animated.View>
  );
}

function ReportCard({ child, result }: { child: ParentChild; result: ExamResult }) {
  const t = useT();
  const school = useSchool();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const badge = resultBadge(result, t);
  const percent = resultPercent(result);
  const remarks = result.remarks?.trim();

  const share = async () => {
    try {
      const outcome = await Share.share({
        message: reportCardText({ schoolName: school.name, studentName: child.name, className: child.className || null, result }, t),
      });
      if (outcome.action === Share.sharedAction) successHaptic();
    } catch {
      // The share sheet failing to open is not something a parent can fix; they can simply try again.
    }
  };

  const rows = result.subjects.length;

  return (
    <>
      <Reveal index={0}>
        <Card>
          <View style={styles.schoolRow}>
            <SchoolMark size={48} />
            <View style={{ flex: 1 }}>
              <AppText variant="heading" numberOfLines={2} ellipsizeMode="tail">
                {school.name}
              </AppText>
              <AppText variant="caption" numberOfLines={1} ellipsizeMode="tail" style={{ fontSize: 13 }}>
                {result.name}
              </AppText>
            </View>
          </View>
          <View style={styles.studentRow}>
            <AppText numberOfLines={1} ellipsizeMode="tail" style={{ fontFamily: fonts.semibold, fontSize: 18 }}>
              {child.name}
            </AppText>
            <AppText variant="caption" style={{ marginTop: 2 }}>
              {[child.className, child.admissionNo ? t('learn.reportCard.admissionNo', { no: child.admissionNo }) : null].filter(Boolean).join(', ')}
            </AppText>
          </View>
        </Card>
      </Reveal>

      <Reveal index={1}>
        <HeroSurface padding={22}>
          <PercentHero percent={percent} badge={badge} summary={marksSummary(result, t)} size={104} numeralSize={30} />
        </HeroSurface>
      </Reveal>

      {rows > 0 ? (
        <Animated.View entering={enterFade(2)}>
          <ListCard>
            <View style={[styles.row, styles.rowDivider]}>
              <AppText variant="caption" style={{ flex: 1, fontSize: 13 }}>
                {t('learn.reportCard.subject')}
              </AppText>
              <AppText variant="caption" style={[styles.marksCol, { fontSize: 13 }]}>
                {t('learn.reportCard.marks')}
              </AppText>
              <AppText variant="caption" style={[styles.gradeCol, { fontSize: 13, fontFamily: fonts.body, color: colors.muted }]}>
                {t('learn.reportCard.grade')}
              </AppText>
            </View>
            {result.subjects.map((s, i) => (
              <SubjectRow key={`${s.name}-${i}`} subject={s} index={i + 2} showDate={result.subjects.filter((o) => o.name === s.name).length > 1} />
            ))}
            <Animated.View
              entering={enterRise(rows + 2)}
              accessible
              accessibilityLabel={
                result.grade
                  ? t('learn.reportCard.spokenGrade', { text: t('learn.reportCard.totalSpoken', { text: marksOutOf(result.totalMarks, result.maxTotal) }), grade: result.grade })
                  : t('learn.reportCard.totalSpoken', { text: marksOutOf(result.totalMarks, result.maxTotal) })
              }
              style={[styles.row, styles.totalRow]}
            >
              <AppText style={{ flex: 1, fontFamily: fonts.bold, fontSize: 16 }}>{t('learn.reportCard.total')}</AppText>
              <AppText tabular style={[styles.marksCol, { fontFamily: fonts.semibold, color: colors.ink }]}>
                {result.totalMarks === null ? (
                  '—'
                ) : (
                  <>
                    <CountUp value={result.totalMarks} delay={400} format={(n) => formatMarks(n)} />
                    {result.maxTotal !== null ? ` / ${formatMarks(result.maxTotal)}` : ''}
                  </>
                )}
              </AppText>
              <AppText style={styles.gradeCol}>{result.grade ?? '—'}</AppText>
            </Animated.View>
          </ListCard>
        </Animated.View>
      ) : null}

      {remarks ? (
        <Reveal index={3} style={{ gap: 20 }}>
          <LearnSectionTitle title={t('learn.reportCard.remarks')} />
          <Card style={{ padding: 18 }}>
            <AppText style={{ fontFamily: fonts.body, fontSize: 15, lineHeight: 22, color: colors.ink }}>{remarks}</AppText>
          </Card>
        </Reveal>
      ) : null}

      <Reveal index={4}>
        <PrimaryButton label={t('learn.reportCard.share')} onPress={() => void share()} />
      </Reveal>
    </>
  );
}

function ExamSelector({ list, shownId, onPick }: { list: ExamResult[]; shownId: number; onPick: (id: number) => void }) {
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  if (list.length < 2) return null;
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
      {list.map((r) => {
        const active = r.id === shownId;
        return (
          <Pressable
            key={r.id}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            accessibilityLabel={`${r.name}, ${percentLabel(resultPercent(r))}`}
            onPress={() => onPick(r.id)}
            style={[styles.chip, active ? { backgroundColor: colors.accent, borderColor: colors.accent } : null]}
          >
            <AppText numberOfLines={1} style={{ fontFamily: fonts.semibold, fontSize: 14, color: active ? colors.onAccent : colors.ink }}>
              {r.name}
            </AppText>
            <AppText tabular style={{ fontSize: 12, color: active ? colors.onAccent : colors.muted }}>
              {percentLabel(resultPercent(r))}
            </AppText>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

function ReportCardBody({ child, examId }: { child: ParentChild; examId: number | null }) {
  const q = useResults(child.id);
  const t = useT();
  const [chosenId, setChosenId] = useState<number | null>(null);
  if (q.isLoading) return <Loading />;
  if (q.isError || !q.data) return <ErrorState message={friendlyError(q.error)} onRetry={() => void q.refetch()} />;
  // All published exams stay on this screen: selector on top, latest shown first.
  const list = q.data.results;
  const shown = selectedResult(list, chosenId, examId);
  if (!shown) {
    return <EmptyState title={t('learn.reportCard.unavailable')} message={t('learn.reportCard.unavailableMessage')} />;
  }
  return (
    <>
      <ExamSelector list={list} shownId={shown.id} onPick={setChosenId} />
      <ReportCard key={shown.id} child={child} result={shown} />
    </>
  );
}

export default function ReportCardScreen() {
  const t = useT();
  const refresh = usePullRefresh();
  const params = useLocalSearchParams<{ examId?: string }>();
  const raw = params.examId === undefined ? NaN : Number(params.examId);
  const examId = Number.isFinite(raw) ? raw : null;
  const { child } = useChildren();
  const results = useResults(child?.id);
  const list = results.data?.results ?? [];
  const shown = selectedResult(list, null, examId);
  const subtitle = child ? [firstName(child.name), child.className, shown?.name].filter(Boolean).join(', ') : undefined;
  return (
    <CollapsingScreen {...refresh} title={t('learn.reportCard.title')} subtitle={subtitle} leading={<BackButton />}>
      <ChildGate>{(selected) => <ReportCardBody child={selected} examId={examId} />}</ChildGate>
    </CollapsingScreen>
  );
}

const createStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    schoolRow: { flexDirection: 'row', alignItems: 'center', gap: 14 },
    studentRow: { marginTop: 16, paddingTop: 16, borderTopWidth: 1, borderTopColor: colors.divider },
    row: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 18, paddingVertical: 14 },
    rowDivider: { borderBottomWidth: 1, borderBottomColor: colors.divider },
    totalRow: { backgroundColor: colors.accentTint, borderBottomLeftRadius: 24, borderBottomRightRadius: 24 },
    marksCol: { minWidth: 76, textAlign: 'right', fontSize: 15 },
    gradeCol: { minWidth: 44, textAlign: 'right', fontFamily: fonts.bold, fontSize: 16, color: colors.ink },
    chipRow: { flexDirection: 'row', gap: 8, paddingVertical: 2 },
    chip: { borderWidth: 1, borderColor: colors.divider, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 8, alignItems: 'center', backgroundColor: colors.card },
  });

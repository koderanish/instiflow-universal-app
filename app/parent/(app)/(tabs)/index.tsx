import { Feather } from '@expo/vector-icons';
import { Link, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { AppState, StyleSheet, Text, View } from 'react-native';

import { AttendanceHero } from '@parent/components/account/attendance-hero';
import { ChildSwitcher } from '@parent/components/account/child-sheet';
import { useErrorText } from '@parent/components/account/error-text';
import { FeeBanner } from '@parent/components/account/fee-banner';
import { StaleBanner } from '@parent/components/account/page-state';
import { ChildGate } from '@parent/components/child-gate';
import { QuickLinks } from '@parent/components/quick-links';
import { AppText, ErrorState, ListCard, ListRow, Loading, Screen } from '@parent/components/ui';
import { SchoolMark } from '@parent/components/account/brand';
import { useSchool } from '@parent/branding';
import { useChildren, useParentInbox, usePrefetchParentTabs, useToday } from '@parent/features/parent/hooks';
import { parentUnreadCount } from '@parent/lib/notices';
import { useLocale, useT } from '@parent/i18n';
import { firstName, greeting } from '@parent/lib/format';
import { attendanceHero, busLine, diaryLine, feesLine } from '@parent/lib/status-copy';
import { PressableScale } from '@parent/motion/pressable-scale';
import { Reveal } from '@parent/motion/reveal';
import { useAuthStore } from '@parent/stores/auth-store';
import { fonts, useStyles, useTheme, type Theme } from '@parent/theme';
import type { ParentChild } from '@parent/types/parent';

/**
 * Hero and status rows for one child. On first load they enter after the greeting (steps 3 and 4);
 * after a switch between children they enter together, so changing child feels like a quick cross-fade.
 */
function TodayBody({ child, stagger }: { child: ParentChild; stagger: boolean }) {
  const t = useT();
  const locale = useLocale();
  const errorText = useErrorText();
  const today = useToday(child.id);
  const inbox = useParentInbox();
  usePrefetchParentTabs(child.id, Boolean(today.data));
  if (today.isLoading) return <Loading label={t('account.today.loadingDay', { name: firstName(child.name) })} />;
  // Saved data stays on screen when a refresh fails (for example offline); only an empty page shows the error.
  if (!today.data) {
    return <ErrorState message={errorText(today.error)} onRetry={() => void today.refetch()} />;
  }
  const d = today.data;
  const classLabel = [d.child.className, d.child.sectionName].filter(Boolean).join(' ') || t('account.today.noClass');
  const hero = d.attendance ? attendanceHero(d.attendance.today.status, firstName(child.name), classLabel, t) : null;
  const bus = busLine(d.bus, t, locale);
  const fees = feesLine(d.fees, t, locale);
  const rows = [
    bus ? { ...bus, icon: 'truck' as const, href: '/parent/(app)/bus' as const } : null,
    { ...diaryLine(d.diary, t), icon: 'book-open' as const, href: '/parent/(app)/diary' as const },
    d.notices && d.notices[0]
      ? { title: t('account.today.fromSchool'), subtitle: d.notices[0].title, tone: 'neutral' as const, icon: 'bell' as const, href: '/parent/(app)/(tabs)/inbox' as const }
      : inbox.data && inbox.data[0]
        ? { title: t('account.today.fromSchool'), subtitle: inbox.data[0].title, tone: 'neutral' as const, icon: 'bell' as const, href: '/parent/(app)/(tabs)/inbox' as const }
        : null,
  ].filter((r): r is NonNullable<typeof r> => !!r);

  return (
    <>
      {today.isError ? <StaleBanner error={today.error} savedAt={today.dataUpdatedAt} /> : null}
      {hero && d.attendance ? (
        <Reveal index={stagger ? 3 : 0}>
          <AttendanceHero hero={hero} status={d.attendance.today.status} />
        </Reveal>
      ) : null}
      {fees ? (
        <Reveal index={stagger ? 3 : 0}>
          <FeeBanner line={fees} />
        </Reveal>
      ) : null}
      <Reveal index={stagger ? 4 : 0}>
        <ListCard>
          {rows.map((r, i) => (
            <ListRow key={r.title} title={r.title} subtitle={r.subtitle} icon={r.icon} dot={r.tone ?? 'neutral'} href={r.href} last={i === rows.length - 1} />
          ))}
        </ListCard>
      </Reveal>
    </>
  );
}

function TodayContent({ child, all }: { child: ParentChild; all: ParentChild[] }) {
  // Remember whether the parent has switched child, to drop the stagger for later changes.
  const [lastId, setLastId] = useState(child.id);
  const [switched, setSwitched] = useState(false);
  if (child.id !== lastId) {
    setLastId(child.id);
    setSwitched(true);
  }
  return (
    <>
      <ChildSwitcher items={all} selectedId={child.id} revealIndex={2} />
      <TodayBody key={child.id} child={child} stagger={!switched} />
      <QuickLinks revealIndex={5} />
    </>
  );
}

export default function TodayScreen() {
  const styles = useStyles(createStyles);
  const t = useT();
  const school = useSchool();
  const { colors } = useTheme();
  const user = useAuthStore((s) => s.user);
  const { refetch } = useChildren();
  const inbox = useParentInbox();
  const unread = parentUnreadCount(inbox.data ?? []);
  const refetchInbox = inbox.refetch;
  useFocusEffect(
    useCallback(() => {
      void refetchInbox();
    }, [refetchInbox]),
  );
  useEffect(() => {
    const sub = AppState.addEventListener('change', (next) => {
      if (next === 'active') void refetchInbox();
    });
    return () => sub.remove();
  }, [refetchInbox]);
  return (
    <Screen onRefresh={() => void refetch()}>
      <Reveal index={0}>
        <View style={styles.header}>
          <View style={styles.school}>
            <SchoolMark size={48} />
            <AppText variant="body" numberOfLines={2} style={{ fontFamily: fonts.bold, fontSize: 17, lineHeight: 22, flexShrink: 1 }}>
              {school.name}
            </AppText>
          </View>
          <Link href="/parent/(app)/(tabs)/inbox" asChild>
            <PressableScale
              accessibilityRole="button"
              accessibilityLabel={unread > 0 ? `${t('account.today.notifications')}, ${unread} unread` : t('account.today.notifications')}
              style={styles.bell}
            >
              <Feather name="bell" size={20} color={colors.ink} />
              {unread > 0 ? (
                <View style={styles.badge}>
                  <Text style={styles.badgeText}>{unread > 99 ? '99+' : unread}</Text>
                </View>
              ) : null}
            </PressableScale>
          </Link>
        </View>
      </Reveal>
      <Reveal index={1}>
        <AppText variant="title">
          {greeting(new Date(), t)},{'\n'}
          {firstName(user?.full_name ?? '')}
        </AppText>
      </Reveal>
      <ChildGate>{(child, all) => <TodayContent child={child} all={all} />}</ChildGate>
    </Screen>
  );
}

const createStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
    school: { flexDirection: 'row', alignItems: 'center', gap: 12, flexShrink: 1 },
    bell: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' },
    badge: { position: 'absolute', top: -2, right: -2, minWidth: 18, height: 18, borderRadius: 9, paddingHorizontal: 4, backgroundColor: '#C2410C', alignItems: 'center', justifyContent: 'center' },
    badgeText: { color: '#FFFFFF', fontSize: 10, fontWeight: '700' },
  });

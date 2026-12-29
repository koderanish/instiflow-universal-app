import { useQueryClient } from '@tanstack/react-query';
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { BackButton } from '@parent/components/account/back-button';
import { AppState, ScrollView, StyleSheet } from 'react-native';

import { useErrorText } from '@parent/components/account/error-text';
import { NoticeRow } from '@parent/components/account/notice-row';
import { SkeletonCards, StaleBanner, useChildPage } from '@parent/components/account/page-state';
import { SelectChip } from '@parent/components/account/select-chip';
import { ChildChips } from '@parent/components/child-chips';
import { CollapsingScreen } from '@parent/components/collapsing-screen';
import { EmptyState, ErrorState, ListCard } from '@parent/components/ui';
import { useSchool } from '@parent/branding';
import { queryKeys, useNotices, useParentInbox } from '@parent/features/parent/hooks';
import { useT } from '@parent/i18n';
import { ALL_CATEGORIES, filterNotices, mergeParentInbox, noticeCategories } from '@parent/lib/notices';
import { Reveal } from '@parent/motion/reveal';
import type { Notice } from '@parent/types/parent';
import { markInboxRead } from '@shared/notifications/api';
import { markRead, type InboxItem } from '@shared/notifications/rules';

function CategoryFilter({ options, value, onChange }: { options: string[]; value: string; onChange: (next: string) => void }) {
  const t = useT();
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filters} style={styles.filterScroll}>
      {[ALL_CATEGORIES, ...options].map((key) => {
        const all = key === ALL_CATEGORIES;
        return (
          <SelectChip
            key={key}
            label={all ? t('account.inbox.all') : key}
            selected={key === value}
            accessibilityLabel={all ? t('account.inbox.showAll') : t('account.inbox.showCategory', { category: key })}
            onPress={() => onChange(key)}
          />
        );
      })}
    </ScrollView>
  );
}

function NoticeList({ notices, onOpenInbox }: { notices: Notice[]; onOpenInbox: (notice: Notice) => void }) {
  const [category, setCategory] = useState(ALL_CATEGORIES);
  const [openKey, setOpenKey] = useState<string | null>(null);
  const options = noticeCategories(notices);
  const active = options.includes(category) ? category : ALL_CATEGORIES;
  const shown = filterNotices(notices, active);
  return (
    <>
      {options.length > 1 ? (
        <Reveal index={0}>
          <CategoryFilter options={options} value={active} onChange={setCategory} />
        </Reveal>
      ) : null}
      <ListCard>
        {shown.map((n, i) => {
          const key = n.inboxId ? `inbox-${n.inboxId}` : `notice-${n.id}`;
          return (
            <Reveal key={key} index={i + 1}>
              <NoticeRow
                notice={n}
                last={i === shown.length - 1}
                expanded={openKey === key}
                onPress={
                  n.inboxId
                    ? () => {
                        setOpenKey((current) => (current === key ? null : key));
                        onOpenInbox(n);
                      }
                    : undefined
                }
              />
            </Reveal>
          );
        })}
      </ListCard>
    </>
  );
}

export default function InboxScreen() {
  const t = useT();
  const school = useSchool();
  const page = useChildPage();
  const notices = useNotices(page.child?.id);
  // Send Update rows live in the shared inbox, not in child notices.
  const inbox = useParentInbox();
  const qc = useQueryClient();
  const errorText = useErrorText();
  const childId = page.child?.id;
  const refetchNotices = notices.refetch;
  const refetchInbox = inbox.refetch;

  const refresh = useCallback(() => {
    void refetchNotices();
    void refetchInbox();
  }, [childId, refetchNotices, refetchInbox]);

  // Fresh on open and when the app comes back to the front.
  useFocusEffect(
    useCallback(() => {
      refresh();
    }, [refresh]),
  );
  useEffect(() => {
    const sub = AppState.addEventListener('change', (next) => {
      if (next === 'active') refresh();
    });
    return () => sub.remove();
  }, [refresh]);

  const onOpenInbox = useCallback(
    (notice: Notice) => {
      if (!notice.inboxId || !notice.unread) return;
      const inboxId = notice.inboxId;
      qc.setQueryData<InboxItem[]>(queryKeys.inbox, (current) =>
        current ? markRead(current, inboxId) : current,
      );
      void markInboxRead(inboxId);
    },
    [qc],
  );

  const merged = mergeParentInbox(notices.data ?? [], inbox.data ?? []);
  const loading = notices.data === undefined && inbox.data === undefined && (notices.isLoading || inbox.isLoading);
  const failed = notices.data === undefined && inbox.data === undefined && (notices.isError || inbox.isError);
  const staleError =
    inbox.isError && inbox.data !== undefined
      ? inbox.error
      : notices.isError && notices.data !== undefined
        ? notices.error
        : null;

  return (
    <CollapsingScreen
      title={t('tab.inbox')}
      leading={<BackButton />}
      subtitle={t('account.inbox.from', { school: school.name })}
      refreshing={notices.isRefetching || inbox.isRefetching}
      onRefresh={() => {
        void page.refetch();
        refresh();
      }}
    >
      {page.child ? (
        <>
          <ChildChips items={page.all} selectedId={page.child.id} />
          {loading ? (
            <SkeletonCards />
          ) : failed ? (
            <ErrorState message={errorText(inbox.error ?? notices.error)} onRetry={refresh} />
          ) : merged.length === 0 ? (
            <EmptyState title={t('account.inbox.emptyTitle')} message={t('account.inbox.emptyMessage')} />
          ) : (
            <>
              {staleError ? (
                <StaleBanner error={staleError} savedAt={inbox.dataUpdatedAt || notices.dataUpdatedAt} />
              ) : null}
              <NoticeList notices={merged} onOpenInbox={onOpenInbox} />
            </>
          )}
        </>
      ) : (
        page.gate
      )}
    </CollapsingScreen>
  );
}

const styles = StyleSheet.create({
  filterScroll: { marginHorizontal: -20 },
  filters: { gap: 8, paddingHorizontal: 20 },
});

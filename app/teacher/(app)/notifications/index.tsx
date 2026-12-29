import { useRouter } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { CollapsingScreen } from '@teacher/components/collapsing-screen';
import { IconTile, type IconName, type Tone } from '@teacher/components/icon-tile';
import { BackButton } from '@teacher/components/ui/app-header';
import { Button } from '@teacher/components/ui/button';
import { EmptyState } from '@teacher/components/ui/empty-state';
import { ErrorState } from '@teacher/components/ui/error-state';
import { Modal } from '@teacher/components/ui/modal';
import { Skeleton } from '@teacher/components/ui/skeleton';
import { Text } from '@teacher/components/ui/text';
import { useInfiniteNotices } from '@teacher/features/dashboard/hooks';
import { useT } from '@teacher/i18n';
import { PressableScale } from '@teacher/motion/pressable-scale';
import { Reveal } from '@teacher/motion/reveal';
import { useAuthStore } from '@teacher/stores/auth-store';
import { markInboxRead } from '@shared/notifications/api';
import { radius, spacing, useStyles, type Theme } from '@teacher/theme';
import { formatTimeAgo, humanizeCode } from '@teacher/utils/format';
import type { Notice } from '@teacher/types/models';

interface NoticeStyle {
  tone: Tone;
  icon: IconName;
}

const DEFAULT_STYLE: NoticeStyle = { tone: 'accent', icon: 'megaphone' };

const TYPE_STYLES: Record<string, NoticeStyle> = {
  default: DEFAULT_STYLE,
  event: { tone: 'bad', icon: 'calendar' },
  message: { tone: 'good', icon: 'chatbubbles' },
  update: { tone: 'warn', icon: 'sparkles' },
  circular: { tone: 'accent', icon: 'document-text' },
};

function noticeStyle(notice: Notice): NoticeStyle {
  const key = (notice.category ?? '').toLowerCase();
  return TYPE_STYLES[key] ?? DEFAULT_STYLE;
}

/** Notifications: real school notices, tap one to read it. */
export default function NotificationsScreen() {
  const router = useRouter();
  const t = useT();
  const styles = useStyles(createStyles);
  const noticesQuery = useInfiniteNotices();
  const [selected, setSelected] = useState<Notice | null>(null);
  const [mineOnly, setMineOnly] = useState(false);
  const user = useAuthStore((state) => state.user);

  const notices = noticesQuery.items;
  const visible = mineOnly && user ? notices.filter((n) => n.created_by === user.id) : notices;
  const selectedStyle = selected ? noticeStyle(selected) : DEFAULT_STYLE;
  const [refreshing, setRefreshing] = useState(false);
  const onRefresh = async () => {
    setRefreshing(true);
    try {
      await Promise.allSettled([noticesQuery.refetch()]);
    } finally {
      setRefreshing(false);
    }
  };

  return (
    <CollapsingScreen
      title={t('notifications.title')}
      leading={<BackButton onBack={() => (router.canGoBack() ? router.back() : router.replace('/teacher/(app)/(tabs)'))} />}
      refreshing={refreshing}
      onRefresh={() => void onRefresh()}
    >
      {noticesQuery.isPending ? (
        <View style={styles.list}>
          <View style={styles.noticeCard}>
            <Skeleton width={40} height={40} />
            <View style={styles.noticeTexts}>
              <Skeleton width={150} height={12} />
              <Skeleton width={90} height={10} />
            </View>
          </View>
          <Text variant="caption" style={styles.centered}>
            {t('notifications.loading')}
          </Text>
        </View>
      ) : noticesQuery.isError && notices.length === 0 ? (
        <ErrorState error={noticesQuery.error} onRetry={() => void onRefresh()} />
      ) : notices.length === 0 ? (
        <EmptyState icon="notifications-off-outline" title={t('notifications.empty.title')} message={t('notifications.empty.message')} />
      ) : (
        <View style={styles.list}>
          <View style={styles.filterRow} accessibilityRole="tablist">
            <PressableScale
              accessibilityRole="tab"
              accessibilityState={{ selected: !mineOnly }}
              accessibilityLabel={t('notifications.filter.all')}
              onPress={() => setMineOnly(false)}
              style={[styles.filterChip, !mineOnly && styles.filterChipActive]}
            >
              <Text variant="caption" style={!mineOnly ? styles.filterTextActive : undefined}>
                {t('notifications.filter.all')}
              </Text>
            </PressableScale>
            <PressableScale
              accessibilityRole="tab"
              accessibilityState={{ selected: mineOnly }}
              accessibilityLabel={t('notifications.filter.mine')}
              onPress={() => setMineOnly(true)}
              style={[styles.filterChip, mineOnly && styles.filterChipActive]}
            >
              <Text variant="caption" style={mineOnly ? styles.filterTextActive : undefined}>
                {t('notifications.filter.mine')}
              </Text>
            </PressableScale>
          </View>
          {visible.length === 0 ? (
            <EmptyState
              icon="notifications-off-outline"
              title={t(mineOnly ? 'notifications.emptyMine.title' : 'notifications.empty.title')}
              message={t(mineOnly ? 'notifications.emptyMine.message' : 'notifications.empty.message')}
            />
          ) : (
            <View style={styles.list}>
              {visible.map((notice, i) => {
                const look = noticeStyle(notice);
                const subtitle = notice.created_by_name ?? (notice.audience_type ? humanizeCode(notice.audience_type) : t('notifications.fallbackSource'));
                return (
                  <Reveal key={notice.id} index={i}>
                    <PressableScale accessibilityRole="button" scaleTo={0.985} style={styles.noticeCard} onPress={() => { setSelected(notice); void markInboxRead(String(notice.id)); }}>
                      <IconTile icon={look.icon} tone={look.tone} />
                      <View style={styles.noticeTexts}>
                        <Text variant="label" numberOfLines={1}>
                          {notice.title}
                        </Text>
                        <Text variant="caption" numberOfLines={1}>
                          {subtitle}
                        </Text>
                      </View>
                      <Text variant="caption">{formatTimeAgo(notice.published_at ?? notice.created_at)}</Text>
                    </PressableScale>
                  </Reveal>
                );
              })}
            </View>
          )}
          {noticesQuery.hasNextPage ? (
            <Button
              label={t('students.loadMore')}
              variant="secondary"
              loading={noticesQuery.isFetchingNextPage}
              onPress={() => void noticesQuery.fetchNextPage()}
            />
          ) : null}
        </View>
      )}

      <Modal visible={selected !== null} onClose={() => setSelected(null)}>
        {selected ? (
          <View style={styles.modalBody}>
            <IconTile icon={selectedStyle.icon} tone={selectedStyle.tone} size={52} />
            <Text variant="title" style={styles.centered}>
              {selected.title}
            </Text>
            <Text variant="caption" style={styles.centered}>
              {[selected.created_by_name, formatTimeAgo(selected.published_at ?? selected.created_at)].filter(Boolean).join(' · ')}
            </Text>
            <Text style={styles.modalContent}>{selected.content}</Text>
          </View>
        ) : null}
      </Modal>
    </CollapsingScreen>
  );
}

const createStyles = ({ colors, shadow }: Theme) =>
  StyleSheet.create({
    list: { gap: spacing.sm + 2 },
    filterRow: { flexDirection: 'row', gap: spacing.sm },
    filterChip: {
      paddingHorizontal: spacing.md + 2,
      paddingVertical: spacing.sm,
      borderRadius: radius.full,
      backgroundColor: colors.card,
      ...shadow.card,
    },
    filterChipActive: { backgroundColor: colors.accent },
    filterTextActive: { color: colors.onAccent },
    noticeCard: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md,
      padding: spacing.md + 2,
      backgroundColor: colors.card,
      borderRadius: radius.card,
      ...shadow.card,
    },
    noticeTexts: { flex: 1, gap: 2 },
    centered: { textAlign: 'center' },
    emptyCard: { alignItems: 'center', padding: spacing.xxl, backgroundColor: colors.card, borderRadius: radius.card, ...shadow.card },
    modalBody: { alignItems: 'center', gap: spacing.sm },
    modalContent: { textAlign: 'center', lineHeight: 21, color: colors.muted },
  });

import { useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { canUseTeacherFeature } from '@teacher/access';
import { CollapsingScreen } from '@teacher/components/collapsing-screen';
import { EmptyState } from '@teacher/components/ui/empty-state';
import { ErrorState } from '@teacher/components/ui/error-state';
import { SkeletonList } from '@teacher/components/ui/skeleton';
import { Text } from '@teacher/components/ui/text';
import { useNow } from '@teacher/features/today/use-now';
import { ConversationRow } from '@teacher/features/inbox/conversation-row';
import { useConversations, useScreenFocused } from '@teacher/features/inbox/hooks';
import { NewMessageModal } from '@teacher/features/inbox/new-message';
import { useT } from '@teacher/i18n';
import { PressableScale } from '@teacher/motion/pressable-scale';
import { useAuthStore } from '@teacher/stores/auth-store';
import { fonts, radius, spacing, useStyles, type Theme } from '@teacher/theme';

/** Messages tab: parents writing to the school, newest first. "+ Notice" opens the notice composer. */
export default function MessagesScreen() {
  const router = useRouter();
  const t = useT();
  const styles = useStyles(createStyles);
  const now = useNow();
  const focused = useScreenFocused();
  const query = useConversations(focused);
  const user = useAuthStore((state) => state.user);
  const canSendNotice = canUseTeacherFeature(user, 'noticeSend');
  const { refetch } = query;
  const [pulling, setPulling] = useState(false);

  const openThread = useCallback((id: string) => router.push({ pathname: '/teacher/(app)/messages/[id]', params: { id } }), [router]);
  const openNotice = useCallback(() => router.push('/teacher/(app)/communication'), [router]);
  const [composing, setComposing] = useState(false);
  const openNew = useCallback(() => setComposing(true), []);
  const closeNew = useCallback(() => setComposing(false), []);
  const onSent = useCallback(
    (id: string) => {
      setComposing(false);
      openThread(id);
    },
    [openThread],
  );
  const onRefresh = useCallback(async () => {
    setPulling(true);
    try {
      await refetch();
    } finally {
      setPulling(false);
    }
  }, [refetch]);

  const conversations = query.data;

  const noticeButton = (
    <View style={styles.actions}>
      <PressableScale accessibilityRole="button" accessibilityLabel={t('inbox.newMessageLabel')} onPress={openNew} hitSlop={6} style={styles.newButton}>
        <Text style={styles.newText}>{t('inbox.newMessage')}</Text>
      </PressableScale>
      {canSendNotice ? (
        <PressableScale accessibilityRole="button" accessibilityLabel={t('inbox.noticeLabel')} onPress={openNotice} hitSlop={6} style={styles.noticeButton}>
          <Text style={styles.noticeText}>{t('inbox.notice')}</Text>
        </PressableScale>
      ) : null}
    </View>
  );

  return (
    <CollapsingScreen
      title={t('inbox.title')}
      subtitle={t('inbox.subtitle')}
      trailing={conversations === undefined && query.isError ? undefined : noticeButton}
      refreshing={pulling}
      onRefresh={() => void onRefresh()}
    >
      {conversations === undefined ? (
        query.isError ? (
          <ErrorState error={query.error} onRetry={() => void refetch()} />
        ) : (
          <SkeletonList count={6} label={t('inbox.loading')} />
        )
      ) : conversations.length === 0 ? (
        <EmptyState icon="chatbubbles-outline" title={t('inbox.empty.title')} message={t('inbox.empty.message')} actionLabel={canSendNotice ? t('inbox.empty.action') : undefined} onAction={canSendNotice ? openNotice : undefined} />
      ) : (
        <View style={styles.list}>
          {query.isError ? (
            <Text variant="caption" style={styles.stale}>
              {t('inbox.stale')}
            </Text>
          ) : null}
          {conversations.map((item, index) => (
            <ConversationRow key={item.id} item={item} index={index} now={now} onOpen={openThread} />
          ))}
        </View>
      )}
      <NewMessageModal visible={composing} onClose={closeNew} onSent={onSent} />
    </CollapsingScreen>
  );
}

const createStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    list: { gap: spacing.sm + 2 },
    stale: { textAlign: 'center' },
    actions: { flexDirection: 'row', gap: spacing.sm },
    newButton: {
      minHeight: 44,
      paddingHorizontal: spacing.lg,
      borderRadius: radius.full,
      backgroundColor: colors.card,
      alignItems: 'center',
      justifyContent: 'center',
    },
    newText: { ...fonts.semibold, fontSize: 14, color: colors.ink },
    noticeButton: {
      minHeight: 44,
      paddingHorizontal: spacing.lg,
      borderRadius: radius.full,
      backgroundColor: colors.accentTint,
      alignItems: 'center',
      justifyContent: 'center',
    },
    noticeText: { ...fonts.semibold, fontSize: 14, color: colors.accentInk },
  });

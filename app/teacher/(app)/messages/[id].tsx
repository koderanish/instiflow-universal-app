import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState, type ComponentRef } from 'react';
import { FlatList, KeyboardAvoidingView, Platform, StyleSheet, View, type ListRenderItem, type NativeScrollEvent, type NativeSyntheticEvent, type TextInput } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { BackButton } from '@teacher/components/ui/app-header';
import { EmptyState } from '@teacher/components/ui/empty-state';
import { ErrorState } from '@teacher/components/ui/error-state';
import { SkeletonList } from '@teacher/components/ui/skeleton';
import { Text } from '@teacher/components/ui/text';
import { DaySeparator, MessageBubble } from '@teacher/features/inbox/bubble';
import { Composer } from '@teacher/features/inbox/composer';
import { useChatThread } from '@teacher/features/inbox/hooks';
import { contextLine, type ChatRow } from '@teacher/features/inbox/rules';
import { useNow } from '@teacher/features/today/use-now';
import { useT } from '@teacher/i18n';
import { spacing, useStyles, type Theme } from '@teacher/theme';

/** Within this many px of the newest message counts as "reading the latest". */
const NEAR_BOTTOM_PX = 120;

/** One parent conversation: bubbles, reply box, optimistic send. Opening it marks the conversation read. */
export default function ConversationScreen() {
  const params = useLocalSearchParams<{ id: string | string[] }>();
  const id = (Array.isArray(params.id) ? params.id[0] : params.id) ?? '';
  const router = useRouter();
  const t = useT();
  const styles = useStyles(createStyles);
  const now = useNow();
  const { query, conversation, rows, hasMessages, send, retry, discard, isFresh } = useChatThread(id);
  const [text, setText] = useState('');
  const inputRef = useRef<ComponentRef<typeof TextInput>>(null);
  const listRef = useRef<FlatList<ChatRow>>(null);
  const nearBottom = useRef(true);

  const newest = rows[0];
  const newestKey = newest?.key;
  const newestIsMine = newest?.type === 'message' && newest.item.sender === 'school' && newest.item.status !== 'sent';

  // Stay on the newest message: always right after the teacher sends, and when a reply lands while at the bottom.
  useEffect(() => {
    if (!newestKey) return;
    if (newestIsMine || nearBottom.current) listRef.current?.scrollToOffset({ offset: 0, animated: true });
  }, [newestKey, newestIsMine]);

  const onScroll = useCallback((e: NativeSyntheticEvent<NativeScrollEvent>) => {
    nearBottom.current = e.nativeEvent.contentOffset.y < NEAR_BOTTOM_PX;
  }, []);

  const onSend = useCallback(() => {
    if (send(text)) setText('');
  }, [send, text]);

  const renderItem = useCallback<ListRenderItem<ChatRow>>(
    ({ item }) => (item.type === 'day' ? <DaySeparator iso={item.iso} now={now} /> : <MessageBubble item={item.item} fresh={isFresh(item.key)} onRetry={retry} onDiscard={discard} />),
    [now, isFresh, retry, discard],
  );

  const title = conversation?.parentName || t('inbox.thread.fallbackTitle');
  const subtitle = conversation ? contextLine(conversation) : '';
  const header = (
    <View style={styles.header}>
      <BackButton onBack={() => (router.canGoBack() ? router.back() : router.replace('/teacher/(app)/(tabs)'))} />
      <View style={styles.headerTexts}>
        <Text variant="label" numberOfLines={1} accessibilityRole="header">
          {title}
        </Text>
        {subtitle ? (
          <Text variant="caption" numberOfLines={1}>
            {subtitle}
          </Text>
        ) : null}
      </View>
    </View>
  );

  if (query.isError && !query.data) {
    return (
      <SafeAreaView edges={['top', 'bottom']} style={styles.screen}>
        {header}
        <ErrorState error={query.error} onRetry={() => void query.refetch()} />
      </SafeAreaView>
    );
  }

  const ready = query.data !== undefined;

  return (
    <SafeAreaView edges={['top']} style={styles.screen}>
      {header}
      <KeyboardAvoidingView behavior="padding" style={styles.body}>
        {!ready ? (
          <View style={styles.skeleton}>
            <SkeletonList count={4} label={t('inbox.loading')} />
          </View>
        ) : (
          <>
            {query.isError ? (
              <Text variant="caption" style={styles.stale}>
                {t('inbox.thread.stale')}
              </Text>
            ) : null}
            {hasMessages ? (
              <View style={styles.listWrap}>
                <FlatList
                  ref={listRef}
                  inverted
                  data={rows}
                  keyExtractor={(row) => row.key}
                  renderItem={renderItem}
                  onScroll={onScroll}
                  scrollEventThrottle={64}
                  keyboardShouldPersistTaps="handled"
                  keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
                  showsVerticalScrollIndicator={false}
                  contentContainerStyle={styles.list}
                  style={StyleSheet.absoluteFill}
                />
              </View>
            ) : (
              <View style={styles.listWrap}>
                <EmptyState icon="chatbubble-ellipses-outline" title={t('inbox.thread.empty.title')} message={t('inbox.thread.empty.message')} />
              </View>
            )}
          </>
        )}
        {ready ? <Composer value={text} onChangeText={setText} onSend={onSend} inputRef={inputRef} /> : null}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const createStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    screen: { flex: 1, backgroundColor: colors.bg },
    header: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingHorizontal: spacing.md, paddingVertical: spacing.sm, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
    headerTexts: { flex: 1, gap: 1 },
    body: { flex: 1 },
    skeleton: { flex: 1, paddingHorizontal: spacing.xl, paddingTop: spacing.lg },
    listWrap: { flex: 1 },
    list: { paddingVertical: 12 },
    stale: { textAlign: 'center', paddingVertical: spacing.sm },
  });

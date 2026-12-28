import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import {
  adminErrorMessage,
  fetchRows,
  pickText,
  postRecord,
} from '@admin/api';
import { AppHeader } from '@teacher/components/ui/app-header';
import { Button } from '@teacher/components/ui/button';
import { Card } from '@teacher/components/ui/card';
import { EmptyState } from '@teacher/components/ui/empty-state';
import { ErrorState } from '@teacher/components/ui/error-state';
import { Input } from '@teacher/components/ui/input';
import { Screen } from '@teacher/components/ui/screen';
import { SkeletonList } from '@teacher/components/ui/skeleton';
import { Text } from '@teacher/components/ui/text';
import { spacing, useStyles, type Theme } from '@teacher/theme';

/** Admin chat thread: read messages, reply in the same conversation. */
export default function AdminChatScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const styles = useStyles(createStyles);
  const queryClient = useQueryClient();
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);

  const messages = useQuery({
    queryKey: ['admin', 'chat', id],
    queryFn: () =>
      fetchRows(`/conversations/${encodeURIComponent(id ?? '')}/messages`, { limit: 100 }),
    enabled: !!id,
  });

  const send = useMutation({
    mutationFn: async () => {
      if (!text.trim()) throw new Error('Write a message first.');
      return postRecord(`/conversations/${encodeURIComponent(id ?? '')}/messages`, {
        text: text.trim(),
      });
    },
    onSuccess: async () => {
      setText('');
      setError(null);
      await queryClient.invalidateQueries({ queryKey: ['admin', 'chat', id] });
      await queryClient.invalidateQueries({ queryKey: ['admin', 'chat'] });
    },
    onError: (caught) => setError(adminErrorMessage(caught)),
  });

  return (
    <Screen refreshing={messages.isRefetching} onRefresh={() => void messages.refetch()}>
      <AppHeader title="Chat" subtitle="Group and parent messages" onBack={() => router.back()} />
      <View style={styles.list}>
        {messages.isPending ? (
          <SkeletonList />
        ) : messages.isError ? (
          <ErrorState error={messages.error} onRetry={() => void messages.refetch()} />
        ) : (messages.data ?? []).length === 0 ? (
          <EmptyState title="Chat" message="No messages yet." icon="chatbubbles-outline" />
        ) : (
          (messages.data ?? []).map((row, index) => (
            <Card key={pickText(row, ['id']) ?? index} style={styles.bubble}>
              <Text variant="caption">
                {pickText(row, ['sender_name', 'sender_role']) ?? 'School'}
              </Text>
              <Text variant="body">{pickText(row, ['text', 'body']) ?? ''}</Text>
              <Text variant="caption">{pickText(row, ['created_at']) ?? ''}</Text>
            </Card>
          ))
        )}
      </View>
      <Card style={styles.composer}>
        <Input
          label="Message"
          value={text}
          onChangeText={setText}
          placeholder="Write a message"
          autoCapitalize="sentences"
        />
        {error ? (
          <Text variant="caption" color="danger">
            {error}
          </Text>
        ) : null}
        <Button label="Send" fullWidth loading={send.isPending} onPress={() => send.mutate()} />
      </Card>
    </Screen>
  );
}

const createStyles = (_theme: Theme) =>
  StyleSheet.create({
    list: { marginTop: spacing.lg, gap: spacing.md },
    bubble: { gap: 2 },
    composer: { gap: spacing.md, marginTop: spacing.lg, marginBottom: spacing.xxl },
  });

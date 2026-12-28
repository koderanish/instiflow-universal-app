import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { adminErrorMessage, postRecord } from '@admin/api';
import { AppHeader } from '@teacher/components/ui/app-header';
import { Button } from '@teacher/components/ui/button';
import { Card } from '@teacher/components/ui/card';
import { Input } from '@teacher/components/ui/input';
import { Screen } from '@teacher/components/ui/screen';
import { Text } from '@teacher/components/ui/text';
import { spacing, useStyles, useTheme, type Theme } from '@teacher/theme';

const AUDIENCES = [
  { key: 'everyone', label: 'Everyone' },
  { key: 'parents', label: 'Parents' },
  { key: 'staff', label: 'Staff' },
] as const;

/** Send Update: one-way notice to parents/staff, separate from Chat. */
export default function AdminSendUpdateScreen() {
  const router = useRouter();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const queryClient = useQueryClient();
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [audience, setAudience] = useState<string>('everyone');
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  const send = useMutation({
    mutationFn: async () => {
      if (!title.trim()) throw new Error('Title is required.');
      if (!message.trim()) throw new Error('Message is required.');
      return postRecord('/communication/updates', {
        title: title.trim(),
        message: message.trim(),
        audience,
      });
    },
    onSuccess: async () => {
      setError(null);
      setSent(true);
      await queryClient.invalidateQueries({ queryKey: ['admin', 'notices'] });
    },
    onError: (caught) => setError(adminErrorMessage(caught)),
  });

  return (
    <Screen>
      <AppHeader
        title="Send update"
        subtitle="Notice to parents or staff."
        onBack={() => router.back()}
      />
      <Card style={styles.card}>
        {sent ? (
          <>
            <Text variant="label">Update sent.</Text>
            <Button label="Done" fullWidth onPress={() => router.back()} />
          </>
        ) : (
          <>
            <View style={styles.chips}>
              {AUDIENCES.map((option) => (
                <Pressable
                  key={option.key}
                  accessibilityRole="button"
                  accessibilityLabel={`Audience ${option.label}`}
                  onPress={() => setAudience(option.key)}
                  style={[
                    styles.chip,
                    { backgroundColor: audience === option.key ? colors.accentTint : colors.card },
                  ]}
                >
                  <Text variant="label">{option.label}</Text>
                </Pressable>
              ))}
            </View>
            <Input label="Title" value={title} onChangeText={setTitle} autoCapitalize="sentences" placeholder="Holiday tomorrow" />
            <Input
              label="Message"
              value={message}
              onChangeText={setMessage}
              autoCapitalize="sentences"
              placeholder="School will remain closed tomorrow."
            />
            {error ? (
              <Text variant="caption" color="danger">
                {error}
              </Text>
            ) : null}
            <Button label="Send update" fullWidth loading={send.isPending} onPress={() => send.mutate()} />
          </>
        )}
      </Card>
    </Screen>
  );
}

const createStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    card: { gap: spacing.md, marginTop: spacing.lg },
    chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
    chip: {
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 999,
      paddingHorizontal: spacing.lg,
      paddingVertical: spacing.sm,
    },
  });

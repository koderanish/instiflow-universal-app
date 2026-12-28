import { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { ApiError } from '@teacher/api/client';
import { FieldInput } from '@teacher/components/form/field-input';
import { Button } from '@teacher/components/ui/button';
import { Input } from '@teacher/components/ui/input';
import { Modal } from '@teacher/components/ui/modal';
import { Text } from '@teacher/components/ui/text';
import { useT } from '@teacher/i18n';
import { PressableScale } from '@teacher/motion/pressable-scale';
import { radius, spacing, useStyles, type Theme } from '@teacher/theme';

import { useMessageCandidates, useStartConversation } from './hooks';
import { validateMessage, type MessageCandidate } from './rules';

interface NewMessageModalProps {
  visible: boolean;
  onClose: () => void;
  onSent: (conversationId: string) => void;
}

/** Start a school-initiated thread: pick a parent from your classes, write the first message. */
export function NewMessageModal({ visible, onClose, onSent }: NewMessageModalProps) {
  const t = useT();
  const styles = useStyles(createStyles);
  const [search, setSearch] = useState('');
  const [parent, setParent] = useState<MessageCandidate | null>(null);
  const [body, setBody] = useState('');

  const candidatesQuery = useMessageCandidates(visible);
  const start = useStartConversation();

  const close = () => {
    setSearch('');
    setParent(null);
    setBody('');
    start.reset();
    onClose();
  };

  const checked = validateMessage(body);

  const submit = () => {
    if (!parent || !checked.ok || start.isPending) return;
    start.mutate(
      { parentId: parent.parent_id, body: checked.body },
      {
        onSuccess: (result) => {
          const id = result.conversation.id;
          close();
          onSent(id);
        },
      },
    );
  };

  const candidates = useMemo(() => {
    const q = search.trim().toLowerCase();
    const all = candidatesQuery.data ?? [];
    const filtered = q === '' ? all : all.filter((p) => p.name.toLowerCase().includes(q) || (p.phone ?? '').includes(q));
    return filtered.slice(0, 8);
  }, [candidatesQuery.data, search]);

  const sendError = start.error instanceof ApiError && start.error.status === 403 ? t('inbox.new.outOfScope') : start.isError ? t('inbox.new.failed') : null;

  return (
    <Modal visible={visible} onClose={close} title={t('inbox.new.title')}>
      <View style={styles.body}>
        <Input
          label={t('inbox.new.searchLabel')}
          value={search}
          onChangeText={(text) => {
            setSearch(text);
            setParent(null);
          }}
          placeholder={t('inbox.new.searchPlaceholder')}
          autoCapitalize="none"
        />
        {candidatesQuery.isPending ? (
          <Text variant="caption">{t('inbox.loading')}</Text>
        ) : candidatesQuery.isError ? (
          <View style={styles.errorRow}>
            <Text variant="caption">{t('inbox.new.failed')}</Text>
            <Button label={t('common.tryAgain')} variant="secondary" size="sm" onPress={() => void candidatesQuery.refetch()} />
          </View>
        ) : candidates.length === 0 ? (
          <Text variant="caption">{search.trim() === '' ? t('inbox.new.noCandidates') : t('inbox.new.noResults')}</Text>
        ) : (
          candidates.map((p) => {
            const selected = parent?.parent_id === p.parent_id;
            return (
              <PressableScale
                key={p.parent_id}
                accessibilityRole="radio"
                accessibilityState={{ selected }}
                accessibilityLabel={p.name}
                onPress={() => setParent(selected ? null : p)}
                style={[styles.row, selected && styles.rowSelected]}
              >
                <View style={styles.rowTexts}>
                  <Text variant="label" numberOfLines={1}>
                    {p.name}
                  </Text>
                  <Text variant="caption" numberOfLines={1}>
                    {[p.phone, p.children].filter(Boolean).join(' · ')}
                  </Text>
                </View>
              </PressableScale>
            );
          })
        )}
        <FieldInput label={t('inbox.new.messageLabel')} value={body} onChangeText={setBody} placeholder={t('inbox.new.messagePlaceholder')} multiline minHeight={96} maxLength={2000} />
        {sendError ? <Text variant="caption">{sendError}</Text> : null}
        <Button label={start.isPending ? t('inbox.new.sending') : t('inbox.new.send')} onPress={submit} loading={start.isPending} disabled={!parent || !body.trim()} />
      </View>
    </Modal>
  );
}

const createStyles = ({ colors, shadow }: Theme) =>
  StyleSheet.create({
    body: { gap: spacing.md },
    row: {
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm,
      borderRadius: radius.card,
      backgroundColor: colors.card,
      ...shadow.card,
    },
    rowSelected: { borderWidth: 1, borderColor: colors.accent },
    rowTexts: { gap: 2 },
    errorRow: { gap: spacing.sm, alignItems: 'flex-start' },
  });

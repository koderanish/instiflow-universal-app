import { memo } from 'react';
import { StyleSheet, View } from 'react-native';

import { Text } from '@teacher/components/ui/text';
import { useLocale, useT } from '@teacher/i18n';
import { PressableScale } from '@teacher/motion/pressable-scale';
import { Reveal } from '@teacher/motion/reveal';
import { fonts, radius, spacing, useStyles, type Theme } from '@teacher/theme';
import { badgeText, contextLine, type InboxConversation } from './rules';
import { rowTimeText } from './time-text';

type Props = {
  item: InboxConversation;
  index: number;
  now: Date;
  onOpen: (id: string) => void;
};

function ConversationRowBase({ item, index, now, onOpen }: Props) {
  const styles = useStyles(createStyles);
  const t = useT();
  const locale = useLocale();
  const unread = item.unread > 0;
  const parent = item.parentName || t('inbox.guardian');
  const context = contextLine(item);
  const preview = item.lastMessage.trim() || t('inbox.noPreview');
  const label = [t('inbox.rowLabel', { parent, context, preview }), unread ? t('inbox.unread', { count: item.unread }) : ''].filter(Boolean).join(' ');

  return (
    <Reveal index={index}>
      <PressableScale accessibilityRole="button" accessibilityLabel={label} scaleTo={0.985} style={styles.row} onPress={() => onOpen(item.id)}>
        <View style={styles.texts}>
          <View style={styles.top}>
            <Text variant="label" numberOfLines={1} style={styles.name}>
              {parent}
            </Text>
            <Text variant="caption" tabular style={unread ? styles.timeUnread : undefined}>
              {rowTimeText(item.lastAt, now, locale, t)}
            </Text>
          </View>
          {context ? (
            <Text variant="caption" numberOfLines={1}>
              {context}
            </Text>
          ) : null}
          <View style={styles.bottom}>
            <Text numberOfLines={1} style={[styles.preview, unread ? styles.previewUnread : null]}>
              {preview}
            </Text>
            {unread ? (
              <View accessibilityElementsHidden importantForAccessibility="no" style={styles.badge}>
                <Text style={styles.badgeText}>{badgeText(item.unread)}</Text>
              </View>
            ) : null}
          </View>
        </View>
      </PressableScale>
    </Reveal>
  );
}

export const ConversationRow = memo(ConversationRowBase);

const createStyles = ({ colors, shadow }: Theme) =>
  StyleSheet.create({
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md,
      padding: spacing.md + 2,
      minHeight: 72,
      backgroundColor: colors.card,
      borderRadius: radius.card,
      ...shadow.card,
    },
    texts: { flex: 1, gap: 2 },
    top: { flexDirection: 'row', alignItems: 'baseline', gap: spacing.sm },
    name: { flex: 1 },
    timeUnread: { color: colors.accentInk, ...fonts.semibold },
    bottom: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
    preview: { flex: 1, fontSize: 14, color: colors.muted },
    previewUnread: { color: colors.ink, ...fonts.semibold },
    badge: {
      minWidth: 22,
      height: 22,
      paddingHorizontal: 6,
      borderRadius: 11,
      backgroundColor: colors.accent,
      alignItems: 'center',
      justifyContent: 'center',
    },
    badgeText: { ...fonts.bold, fontSize: 11, color: colors.onAccent, fontVariant: ['tabular-nums'] },
  });

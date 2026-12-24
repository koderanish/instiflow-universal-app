import { Ionicons } from '@expo/vector-icons';
import { memo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { Easing, FadeInUp, ReduceMotion } from 'react-native-reanimated';

import { useLocale, useT } from '@teacher/i18n';
import { PressableScale } from '@teacher/motion/pressable-scale';
import { ENTER_MS, ENTER_OFFSET } from '@teacher/motion/tokens';
import { fonts, useStyles, useTheme, type Theme } from '@teacher/theme';
import type { ThreadItem } from './rules';
import { clockText, dayText } from './time-text';

/**
 * Rises into place. The list is inverted, so each cell is flipped: a negative offset reads as
 * "from just below" on screen. Opacity and transform only, and it follows the system reduce-motion setting.
 */
const arrive = FadeInUp.duration(ENTER_MS)
  .easing(Easing.out(Easing.cubic))
  .withInitialValues({ opacity: 0, transform: [{ translateY: -ENTER_OFFSET }] })
  .reduceMotion(ReduceMotion.System);

type BubbleProps = {
  item: ThreadItem;
  /** True only for messages that arrived after the screen first loaded. */
  fresh: boolean;
  onRetry: (localId: string) => void;
  onDiscard: (localId: string) => void;
};

/** School replies sit on the right in the accent colour; the parent's messages on the left. */
function BubbleBase({ item, fresh, onRetry, onDiscard }: BubbleProps) {
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const t = useT();
  const mine = item.sender === 'school';
  const time = clockText(item.createdAt, t);
  const who = item.senderName ?? t(mine ? 'inbox.thread.you' : 'inbox.thread.parent');
  const localId = item.localId;

  return (
    <Animated.View entering={fresh ? arrive : undefined} style={[styles.row, mine ? styles.rowMine : styles.rowTheirs]}>
      {item.senderName ? <Text style={styles.sender}>{item.senderName}</Text> : null}
      <View
        accessible
        accessibilityLabel={t('inbox.thread.bubbleLabel', { who, time, body: item.body })}
        style={[styles.bubble, mine ? styles.bubbleMine : styles.bubbleTheirs, item.status === 'sending' && styles.dim]}
      >
        <Text selectable style={[styles.body, mine ? styles.bodyMine : styles.bodyTheirs]}>
          {item.body}
        </Text>
      </View>
      {item.status === 'failed' && localId ? (
        <View style={styles.metaRow}>
          <Ionicons name="alert-circle" size={13} color={colors.badFg} />
          <Text style={[styles.meta, styles.noMargin, { color: colors.badFg }]}>{t('inbox.thread.failed')}</Text>
          <PressableScale accessibilityRole="button" accessibilityLabel={t('inbox.thread.retryLabel')} hitSlop={10} haptic="tap" onPress={() => onRetry(localId)}>
            <Text style={styles.action}>{t('inbox.thread.retry')}</Text>
          </PressableScale>
          <PressableScale accessibilityRole="button" accessibilityLabel={t('inbox.thread.discardLabel')} hitSlop={10} haptic="tap" onPress={() => onDiscard(localId)}>
            <Text style={[styles.action, { color: colors.muted }]}>{t('inbox.thread.discard')}</Text>
          </PressableScale>
        </View>
      ) : (
        <Text style={styles.meta}>{item.status === 'sending' ? t('inbox.thread.sending') : time}</Text>
      )}
    </Animated.View>
  );
}

export const MessageBubble = memo(BubbleBase);

export function DaySeparator({ iso, now }: { iso: string; now: Date }) {
  const styles = useStyles(createStyles);
  const locale = useLocale();
  const t = useT();
  return (
    <View style={styles.dayWrap}>
      <View style={styles.dayPill}>
        <Text style={styles.dayText}>{dayText(iso, now, locale, t)}</Text>
      </View>
    </View>
  );
}

const createStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    row: { paddingHorizontal: 16, marginVertical: 4, maxWidth: '86%' },
    rowMine: { alignSelf: 'flex-end', alignItems: 'flex-end' },
    rowTheirs: { alignSelf: 'flex-start', alignItems: 'flex-start' },
    sender: { ...fonts.semibold, fontSize: 12, color: colors.muted, marginBottom: 3, marginHorizontal: 4 },
    bubble: { paddingHorizontal: 14, paddingVertical: 10, borderRadius: 20 },
    bubbleMine: { backgroundColor: colors.accent, borderBottomRightRadius: 6 },
    bubbleTheirs: { backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, borderBottomLeftRadius: 6 },
    dim: { opacity: 0.7 },
    body: { ...fonts.medium, fontSize: 16, lineHeight: 22 },
    bodyMine: { color: colors.onAccent },
    bodyTheirs: { color: colors.ink },
    metaRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4, marginHorizontal: 4 },
    meta: { ...fonts.body, fontSize: 12, color: colors.faint, marginTop: 4, marginHorizontal: 4, fontVariant: ['tabular-nums'] },
    noMargin: { marginTop: 0, marginHorizontal: 0 },
    action: { ...fonts.bold, fontSize: 12, color: colors.accentInk, paddingHorizontal: 2 },
    dayWrap: { alignItems: 'center', marginVertical: 14 },
    dayPill: { backgroundColor: colors.divider, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 4 },
    dayText: { ...fonts.semibold, fontSize: 12, color: colors.muted },
  });

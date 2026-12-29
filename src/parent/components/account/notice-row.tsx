import { Feather } from '@expo/vector-icons';
import { Link } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { IconBadge } from '@parent/components/icon-badge';
import { AppText } from '@parent/components/ui';
import { useLocale, useT } from '@parent/i18n';
import { postedLabel } from '@parent/lib/dates';
import { categoryLabel, priorityInfo } from '@parent/lib/notices';
import { PressableScale } from '@parent/motion/pressable-scale';
import { fonts, useStyles, useTheme, type Palette, type Theme } from '@parent/theme';
import type { Notice } from '@parent/types/parent';

const toneColor = (colors: Palette) => ({ bad: colors.badFg, warn: colors.warnFg, good: colors.goodDot, neutral: colors.accent }) as const;

/** One row in the Inbox list. Send Update rows show an unread dot and open in place; old notices open their page. */
export function NoticeRow({
  notice,
  last,
  expanded,
  onPress,
}: {
  notice: Notice;
  last?: boolean;
  expanded?: boolean;
  onPress?: () => void;
}) {
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const t = useT();
  const locale = useLocale();
  const priority = priorityInfo(notice.priority, t);
  const category = categoryLabel(notice.category);
  const when = postedLabel(notice.postedAt, new Date(), t, locale);
  const meta = [when, category].filter(Boolean).join(' · ');
  const body = (
    <View style={[styles.row, !last && styles.divider]}>
      <IconBadge name={priority ? 'alert-circle' : 'bell'} tone={priority?.tone ?? 'neutral'} />
      <View style={{ flex: 1 }}>
        <View style={styles.meta}>
          {notice.unread ? <View style={[styles.unreadDot, { backgroundColor: colors.accent }]} /> : null}
          <AppText variant="caption" numberOfLines={1} style={{ fontFamily: fonts.medium, fontSize: 13, flexShrink: 1 }}>
            {meta}
          </AppText>
          {priority ? <AppText style={[styles.priority, { color: toneColor(colors)[priority.tone] }]}>{priority.label}</AppText> : null}
        </View>
        <AppText style={[styles.title, notice.unread ? { fontFamily: fonts.bold } : null]}>{notice.title}</AppText>
        {notice.content ? (
          <AppText variant="caption" numberOfLines={expanded ? undefined : 2} style={styles.preview}>
            {notice.content}
          </AppText>
        ) : null}
      </View>
      <Feather name={expanded ? 'chevron-down' : 'chevron-right'} size={18} color={colors.faint} />
    </View>
  );
  const label = `${notice.title}. ${notice.unread ? 'Unread. ' : ''}${priority ? `${priority.label}. ` : ''}${meta}`;
  if (onPress) {
    return (
      <PressableScale accessibilityRole="button" accessibilityLabel={label} scaleTo={0.985} onPress={onPress}>
        {body}
      </PressableScale>
    );
  }
  return (
    <Link href={{ pathname: '/parent/(app)/notice', params: { id: String(notice.id) } }} asChild>
      <PressableScale accessibilityRole="button" accessibilityLabel={label} scaleTo={0.985}>
        {body}
      </PressableScale>
    </Link>
  );
}

const createStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 18, paddingVertical: 16, minHeight: 64 },
    divider: { borderBottomWidth: 1, borderBottomColor: colors.divider },
    meta: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    unreadDot: { width: 8, height: 8, borderRadius: 4 },
    priority: { fontFamily: fonts.bold, fontSize: 12 },
    title: { fontFamily: fonts.semibold, fontSize: 17, lineHeight: 22, marginTop: 4 },
    preview: { fontSize: 15, lineHeight: 22, marginTop: 2 },
  });

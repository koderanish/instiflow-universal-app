import { StyleSheet, Text as RNText, View } from 'react-native';

import { useT } from '@teacher/i18n';
import { humanizeCode } from '@teacher/utils/format';
import { fonts, radius, spacing, useStyles, useThemed, type Theme } from '@teacher/theme';

type Tone = 'neutral' | 'primary' | 'success' | 'warning' | 'danger' | 'info';

export interface BadgeProps {
  label: string;
  tone?: Tone;
}

const toneColors = ({ colors }: Theme): Record<Tone, { background: string; color: string }> => ({
  neutral: { background: colors.divider, color: colors.muted },
  primary: { background: colors.accentTint, color: colors.accentInk },
  success: { background: colors.goodBg, color: colors.goodFg },
  warning: { background: colors.warnBg, color: colors.warnFg },
  danger: { background: colors.badBg, color: colors.badFg },
  info: { background: colors.accentTint, color: colors.accentInk },
});

/** Small rounded label chip for statuses, counts and categories. */
export function Badge({ label, tone = 'neutral' }: BadgeProps) {
  const styles = useStyles(createStyles);
  const toneStyle = useThemed(toneColors)[tone];
  return (
    <View style={[styles.badge, { backgroundColor: toneStyle.background }]}>
      <RNText style={[styles.label, { color: toneStyle.color }]}>{label}</RNText>
    </View>
  );
}

/** Maps free-form backend status strings to a presentation tone. */
export function StatusBadge({ status }: { status: string | null | undefined }) {
  const t = useT();
  const normalized = (status ?? '').toLowerCase();
  let tone: Tone = 'neutral';
  if (['active', 'published', 'approved', 'present', 'completed', 'scheduled'].includes(normalized)) {
    tone = 'success';
  } else if (['draft', 'pending', 'upcoming', 'in_progress'].includes(normalized)) {
    tone = 'warning';
  } else if (['cancelled', 'rejected', 'archived', 'absent'].includes(normalized)) {
    tone = 'danger';
  } else if (normalized === 'high' || normalized === 'urgent') {
    tone = 'danger';
  }
  return <Badge label={status ? humanizeCode(status) : t('common.unknown')} tone={tone} />;
}

const createStyles = () =>
  StyleSheet.create({
    badge: {
      borderRadius: radius.full,
      paddingHorizontal: spacing.md - 2,
      paddingVertical: 4,
      alignSelf: 'flex-start',
    },
    label: {
      ...fonts.bold,
      fontSize: 10,
      letterSpacing: 0.3,
      textTransform: 'uppercase',
    },
  });

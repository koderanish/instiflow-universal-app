import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { IconTile } from '@teacher/components/icon-tile';
import { Text } from '@teacher/components/ui/text';
import { classLabel, displayTime, roomLabel, type UpNext } from '@teacher/features/today/plan';
import { useT } from '@teacher/i18n';
import { enterFade } from '@teacher/motion/presets';
import { PressableScale } from '@teacher/motion/pressable-scale';
import { fonts, radius, spacing, useStyles, useTheme, type Theme } from '@teacher/theme';
import { CountText } from './count-text';

/** The one thing to do next: the running or next class, and a single big button to take its attendance. */
export function UpNextCard({ upNext, taken, onTakeAttendance }: { upNext: UpNext; taken?: boolean; onTakeAttendance?: () => void }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const { period, state, startsInMinutes } = upNext;
  const { slot } = period;
  const chip = state === 'current' ? t('dashboard.upNext.now') : startsInMinutes < 60 ? t('dashboard.upNext.inMinutes', { minutes: startsInMinutes }) : null;
  const room = roomLabel(slot.room);
  const meta = [`${displayTime(period.startTime)} – ${displayTime(period.endTime)}`, room ? t('dashboard.upNext.room', { room }) : null].filter(Boolean).join(' · ');

  return (
    // Keyed by period so the card fades to the next class when one ends, instead of snapping.
    <Animated.View key={period.id} entering={enterFade()} style={styles.card}>
      <View style={styles.topRow}>
        <Text variant="label" style={styles.eyebrow}>
          {t('dashboard.upNext.title')}
        </Text>
        {chip ? (
          <View style={styles.chip}>
            <CountText text={chip} style={styles.chipText} />
          </View>
        ) : null}
      </View>

      <View style={styles.body}>
        <Text style={styles.className} numberOfLines={2}>
          {classLabel(slot)}
        </Text>
        {slot.subject ? (
          <Text style={styles.subject} numberOfLines={1}>
            {slot.subject}
          </Text>
        ) : null}
        <View style={styles.metaRow}>
          <Ionicons name="time-outline" size={16} color={colors.onAccent} style={styles.metaIcon} />
          <Text style={styles.meta} numberOfLines={1}>
            {meta}
          </Text>
        </View>
      </View>

      {onTakeAttendance ? (
      <PressableScale
        accessibilityRole="button"
        accessibilityLabel={`${taken ? t('dashboard.attendanceDone') : t('dashboard.takeAttendance')}, ${classLabel(slot)}`}
        haptic="press"
        scaleTo={0.97}
        onPress={onTakeAttendance}
        style={styles.button}
      >
        <IconTile icon="checkmark-done" size={32} />
        <Text style={styles.buttonLabel}>{taken ? t('dashboard.attendanceDone') : t('dashboard.takeAttendance')}</Text>
        <Ionicons name="arrow-forward" size={20} color={colors.accentInk} />
      </PressableScale>
      ) : null}
    </Animated.View>
  );
}

const createStyles = ({ colors, shadow }: Theme) =>
  StyleSheet.create({
    card: { backgroundColor: colors.accent, borderRadius: radius.hero, padding: spacing.xl, gap: spacing.xl, ...shadow.card },
    topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    eyebrow: { color: colors.onAccent, opacity: 0.85, textTransform: 'uppercase', letterSpacing: 0.8 },
    chip: { backgroundColor: colors.card, borderRadius: radius.full, paddingHorizontal: spacing.md, paddingVertical: 4 },
    chipText: { ...fonts.semibold, color: colors.accentInk },
    body: { gap: 4 },
    className: { ...fonts.bold, fontSize: 30, lineHeight: 34, letterSpacing: -0.6, color: colors.onAccent },
    subject: { ...fonts.medium, fontSize: 17, color: colors.onAccent },
    metaRow: { flexDirection: 'row', alignItems: 'center', marginTop: spacing.sm },
    metaIcon: { opacity: 0.85, marginRight: 6 },
    meta: { fontSize: 15, color: colors.onAccent, opacity: 0.85, fontVariant: ['tabular-nums'] },
    button: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md,
      minHeight: 60,
      paddingHorizontal: spacing.lg,
      paddingVertical: spacing.sm,
      borderRadius: radius.button,
      backgroundColor: colors.card,
    },
    buttonLabel: { ...fonts.semibold, flex: 1, fontSize: 17, color: colors.accentInk },
  });

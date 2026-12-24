import { Link, type Href } from 'expo-router';
import type { PropsWithChildren, ReactNode } from 'react';
import { ActivityIndicator, RefreshControl, ScrollView, StyleSheet, Text, View, type StyleProp, type TextProps, type TextStyle, type ViewStyle } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Feather } from '@expo/vector-icons';

import { IconBadge } from '@parent/components/icon-badge';
import { PressableScale } from '@parent/motion/pressable-scale';
import { SkeletonCard } from '@parent/motion/skeleton';
import { useT } from '@parent/i18n';
import { fonts, radius, useStyles, useTheme, useThemed, type Theme } from '@parent/theme';
import type { Tone } from '@parent/lib/status-copy';

type Variant = 'title' | 'heading' | 'body' | 'caption' | 'label';

const textStyles = ({ colors }: Theme): Record<Variant, TextStyle> => ({
  title: { fontFamily: fonts.semibold, fontSize: 30, lineHeight: 33, letterSpacing: -0.75, color: colors.ink },
  heading: { fontFamily: fonts.semibold, fontSize: 17, color: colors.ink },
  body: { fontFamily: fonts.medium, fontSize: 16, color: colors.ink },
  caption: { fontFamily: fonts.body, fontSize: 14, color: colors.muted },
  label: { fontFamily: fonts.semibold, fontSize: 14, color: colors.ink },
});

/** `tabular` keeps digits the same width so changing numbers (marks, ₹, counts) do not jiggle. */
export function AppText({ variant = 'body', style, tabular, ...rest }: TextProps & { variant?: Variant; tabular?: boolean }) {
  const styles = useStyles(textStyles);
  return <Text {...rest} style={[styles[variant], tabular ? tabularStyle : null, style]} />;
}

const tabularStyle: TextStyle = { fontVariant: ['tabular-nums'] };

export function Display({ children, style }: PropsWithChildren<{ style?: StyleProp<TextStyle> }>) {
  const { colors } = useTheme();
  return (
    <Text maxFontSizeMultiplier={1.2} style={[{ fontFamily: fonts.display, fontSize: 64, lineHeight: 64, color: colors.ink, letterSpacing: -1, fontVariant: ['tabular-nums'] }, style]}>
      {children}
    </Text>
  );
}

/** Scrolling page on the app background. `tabs` leaves room for the bottom tab bar. */
export function Screen({
  children,
  scroll = true,
  header,
  refreshing,
  onRefresh,
}: PropsWithChildren<{ scroll?: boolean; header?: ReactNode; refreshing?: boolean; onRefresh?: () => void }>) {
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const body = scroll ? (
    <ScrollView
      contentContainerStyle={styles.page}
      showsVerticalScrollIndicator={false}
      refreshControl={onRefresh ? <RefreshControl refreshing={!!refreshing} onRefresh={onRefresh} tintColor={colors.accent} /> : undefined}
    >
      {children}
    </ScrollView>
  ) : (
    <View style={styles.page}>{children}</View>
  );
  return (
    <SafeAreaView edges={['top']} style={styles.screen}>
      {header}
      {body}
    </SafeAreaView>
  );
}

export function Card({ children, style, hero }: PropsWithChildren<{ style?: StyleProp<ViewStyle>; hero?: boolean }>) {
  const styles = useStyles(createStyles);
  return <View style={[styles.card, hero && styles.hero, style]}>{children}</View>;
}

export const toneColors = ({ colors }: Theme): Record<Tone, { bg: string; fg: string }> => ({
  good: { bg: colors.goodBg, fg: colors.goodFg },
  warn: { bg: colors.warnBg, fg: colors.warnFg },
  bad: { bg: colors.badBg, fg: colors.badFg },
  neutral: { bg: colors.accentTint, fg: colors.accentInk },
});

export function Chip({ label, tone = 'neutral' }: { label: string; tone?: Tone }) {
  const styles = useStyles(createStyles);
  const c = useThemed(toneColors)[tone];
  return (
    <View style={[styles.chip, { backgroundColor: c.bg }]}>
      <View style={[styles.chipDot, { backgroundColor: c.fg }]} />
      <Text style={[styles.chipText, { color: c.fg }]}>{label}</Text>
    </View>
  );
}

export function ListCard({ children }: PropsWithChildren) {
  const styles = useStyles(createStyles);
  const { shadow } = useTheme();
  return <View style={[styles.listCard, shadow.card]}>{children}</View>;
}

export function ListRow({
  title,
  subtitle,
  href,
  dot,
  icon,
  last,
  right,
}: {
  title: string;
  subtitle?: string;
  href?: Href;
  dot?: Tone;
  /** Leading icon tile. When set it carries the tone, so the small dot is not drawn. */
  icon?: React.ComponentProps<typeof Feather>['name'];
  last?: boolean;
  right?: ReactNode;
}) {
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const inner = (
    <View style={[styles.row, !last && styles.rowDivider]}>
      {icon ? <IconBadge name={icon} tone={dot ?? 'neutral'} /> : null}
      <View style={{ flex: 1 }}>
        <AppText variant="body" style={{ fontFamily: fonts.semibold }}>
          {title}
        </AppText>
        {subtitle ? (
          <AppText variant="caption" style={{ marginTop: 2 }}>
            {subtitle}
          </AppText>
        ) : null}
      </View>
      {dot && !icon ? <View style={[styles.dot, { backgroundColor: dot === 'good' ? colors.goodDot : dot === 'bad' ? colors.badFg : dot === 'warn' ? colors.warnFg : colors.accent }]} /> : null}
      {right}
      {href ? <Feather name="chevron-right" size={18} color={colors.faint} /> : null}
    </View>
  );
  if (!href) return inner;
  return (
    <Link href={href} asChild>
      <PressableScale accessibilityRole="button" accessibilityLabel={title} scaleTo={0.985}>
        {inner}
      </PressableScale>
    </Link>
  );
}

export function PrimaryButton({ label, onPress, loading, disabled }: { label: string; onPress: () => void; loading?: boolean; disabled?: boolean }) {
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const off = disabled || loading;
  return (
    <PressableScale accessibilityRole="button" accessibilityState={{ disabled: !!off, busy: !!loading }} disabled={off} haptic="press" scaleTo={0.97} onPress={onPress} style={styles.button}>
      {loading ? <ActivityIndicator color={colors.onAccent} /> : <Text maxFontSizeMultiplier={1.3} style={styles.buttonText}>{label}</Text>}
    </PressableScale>
  );
}

export function BackHeader({ title, subtitle, onBack }: { title: string; subtitle?: string; onBack: () => void }) {
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const t = useT();
  return (
    <View style={styles.backHeader}>
      <PressableScale accessibilityRole="button" accessibilityLabel={t('common.back')} onPress={onBack} style={styles.backButton} hitSlop={8}>
        <Feather name="chevron-left" size={22} color={colors.ink} />
      </PressableScale>
      <View>
        <AppText variant="title" style={{ fontSize: 26, lineHeight: 29 }}>
          {title}
        </AppText>
        {subtitle ? <AppText variant="caption">{subtitle}</AppText> : null}
      </View>
    </View>
  );
}

/** Shape-of-the-page placeholder instead of a spinner. `label` is read out by screen readers. */
export function Loading({ label }: { label?: string }) {
  const t = useT();
  return (
    <View accessibilityRole="progressbar" accessibilityLabel={label ?? t('common.loading')} style={{ gap: 16 }}>
      <SkeletonCard tall />
      <SkeletonCard />
    </View>
  );
}

export function EmptyState({ title, message, icon }: { title: string; message?: string; icon?: React.ComponentProps<typeof Feather>['name'] }) {
  const styles = useStyles(createStyles);
  return (
    <View style={styles.center}>
      {icon ? (
        <View style={{ marginBottom: 16 }}>
          <IconBadge name={icon} size={64} />
        </View>
      ) : null}
      <AppText variant="heading" style={{ textAlign: 'center' }}>{title}</AppText>
      {message ? <AppText variant="caption" style={{ textAlign: 'center', marginTop: 6, lineHeight: 21 }}>{message}</AppText> : null}
    </View>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  const styles = useStyles(createStyles);
  const t = useT();
  return (
    <View style={styles.center}>
      <AppText variant="heading" style={{ textAlign: 'center' }}>{t('common.couldNotRefresh')}</AppText>
      <AppText variant="caption" style={{ textAlign: 'center', marginTop: 6, lineHeight: 21 }}>{message}</AppText>
      {onRetry ? (
        <View style={{ marginTop: 18, alignSelf: 'stretch', paddingHorizontal: 40 }}>
          <PrimaryButton label={t('common.tryAgain')} onPress={onRetry} />
        </View>
      ) : null}
    </View>
  );
}

const createStyles = ({ colors, shadow }: Theme) =>
  StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  page: { paddingHorizontal: 20, paddingTop: 20, paddingBottom: 40, gap: 20 },
  card: { backgroundColor: colors.card, borderRadius: radius.card, padding: 20, ...shadow.card },
  hero: { borderRadius: radius.hero, padding: 24 },
  chip: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 8, height: 30, paddingHorizontal: 12, borderRadius: 15 },
  chipDot: { width: 7, height: 7, borderRadius: 4 },
  chipText: { fontFamily: fonts.semibold, fontSize: 13 },
  listCard: { backgroundColor: colors.card, borderRadius: radius.card },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 18, paddingVertical: 16 },
  rowDivider: { borderBottomWidth: 1, borderBottomColor: colors.divider },
  dot: { width: 9, height: 9, borderRadius: 5 },
  button: { height: 56, borderRadius: radius.button, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' },
  buttonText: { fontFamily: fonts.bold, fontSize: 16, color: colors.onAccent },
  backHeader: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 20, paddingTop: 12 },
  backButton: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' },
  center: { alignItems: 'center', justifyContent: 'center', paddingVertical: 48, paddingHorizontal: 32 },
  });

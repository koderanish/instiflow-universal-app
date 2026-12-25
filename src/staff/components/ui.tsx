import { Ionicons } from '@expo/vector-icons';
import { useEffect, useState, type ComponentProps, type PropsWithChildren, type ReactNode } from 'react';
import { ActivityIndicator, Image, StyleSheet, Text, TextInput, View, type StyleProp, type TextInputProps, type TextStyle, type ViewStyle } from 'react-native';

import { isUsableLogo } from '@staff/branding/rules';
import { SCHOOL } from '@staff/config/school';
import { PressableScale } from '@staff/motion/pressable-scale';
import { useAuthStore } from '@staff/stores/auth-store';
import { fonts, radius, useStyles, useTheme, type Theme } from '@staff/theme';

type IconName = ComponentProps<typeof Ionicons>['name'];

type Variant = 'display' | 'title' | 'heading' | 'body' | 'caption' | 'label';

const TEXT: Record<Variant, TextStyle> = {
  display: { fontFamily: fonts.display, fontSize: 36, lineHeight: 40 },
  title: { fontFamily: fonts.display, fontSize: 28, lineHeight: 32 },
  heading: { fontFamily: fonts.semibold, fontSize: 17, lineHeight: 24 },
  body: { fontFamily: fonts.body, fontSize: 15, lineHeight: 22 },
  caption: { fontFamily: fonts.medium, fontSize: 13, lineHeight: 18 },
  label: { fontFamily: fonts.semibold, fontSize: 12, lineHeight: 16, letterSpacing: 0.6, textTransform: 'uppercase' },
};

export function AppText({ variant = 'body', muted, style, ...rest }: React.ComponentProps<typeof Text> & { variant?: Variant; muted?: boolean }) {
  const { colors } = useTheme();
  return <Text {...rest} style={[TEXT[variant], { color: muted || variant === 'caption' || variant === 'label' ? colors.muted : colors.ink }, style]} />;
}

export function Card({ children, style }: PropsWithChildren<{ style?: StyleProp<ViewStyle> }>) {
  const styles = useStyles(createStyles);
  return <View style={[styles.card, style]}>{children}</View>;
}

type ButtonTone = 'primary' | 'outline' | 'danger';

export function Button({
  label,
  onPress,
  onLongPress,
  tone = 'primary',
  icon,
  loading,
  disabled,
  height = 56,
}: {
  label: string;
  onPress?: () => void;
  onLongPress?: () => void;
  tone?: ButtonTone;
  icon?: IconName;
  loading?: boolean;
  disabled?: boolean;
  height?: number;
}) {
  const { colors, shadow } = useTheme();
  const bg = tone === 'primary' ? colors.accent : colors.card;
  const fg = tone === 'primary' ? colors.onAccent : tone === 'danger' ? colors.badFg : colors.ink;
  const border = tone === 'primary' ? 'transparent' : colors.border;
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      onLongPress={onLongPress}
      delayLongPress={onLongPress ? 1200 : undefined}
      disabled={disabled || loading}
      haptic={tone === 'primary' ? 'press' : 'tap'}
      style={[
        { height, borderRadius: radius.button, backgroundColor: bg, borderWidth: tone === 'primary' ? 0 : 1.5, borderColor: border, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10 },
        tone === 'primary' ? { shadowColor: colors.accent, shadowOpacity: 0.35, shadowRadius: 10, shadowOffset: { width: 0, height: 6 }, elevation: 4 } : shadow.card,
      ]}
    >
      {loading ? <ActivityIndicator color={fg} /> : icon ? <Ionicons name={icon} size={20} color={fg} /> : null}
      <Text style={{ fontFamily: fonts.semibold, fontSize: 17, color: fg }}>{label}</Text>
    </PressableScale>
  );
}

type Tone = 'accent' | 'good' | 'warn' | 'bad' | 'neutral';

export function Chip({ label, tone = 'accent', dot }: { label: string; tone?: Tone; dot?: boolean }) {
  const { colors } = useTheme();
  const map: Record<Tone, [string, string]> = {
    accent: [colors.accentTint, colors.accentInk],
    good: [colors.goodBg, colors.goodFg],
    warn: [colors.warnBg, colors.warnFg],
    bad: [colors.badBg, colors.badFg],
    neutral: [colors.divider, colors.muted],
  };
  const [bg, fg] = map[tone];
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999, backgroundColor: bg }}>
      {dot ? <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: fg }} /> : null}
      <Text style={{ fontFamily: fonts.semibold, fontSize: 12, color: fg }}>{label}</Text>
    </View>
  );
}

export function IconTile({ name, tone = 'accent' }: { name: IconName; tone?: Tone }) {
  const { colors } = useTheme();
  const bg = tone === 'good' ? colors.goodBg : tone === 'bad' ? colors.badBg : colors.accentTint;
  const fg = tone === 'good' ? colors.goodFg : tone === 'bad' ? colors.badFg : colors.accentInk;
  return (
    <View style={{ width: 44, height: 44, borderRadius: 16, backgroundColor: bg, alignItems: 'center', justifyContent: 'center' }}>
      <Ionicons name={name} size={22} color={fg} />
    </View>
  );
}

/** The school's logo tile. Shows the logged-in institution's logo if set, otherwise its code/initials. */
export function BrandMark({ size = 36 }: { size?: number }) {
  const { colors } = useTheme();
  const institution = useAuthStore((s) => s.user?.institution);
  const [failed, setFailed] = useState(false);
  const rawLogo = institution?.logo_url?.trim();
  const logoUrl = !failed && isUsableLogo(rawLogo) ? rawLogo : null;
  const code = institution?.code?.trim() || SCHOOL.shortName;

  useEffect(() => {
    setFailed(false);
  }, [rawLogo]);

  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size * 0.33,
        backgroundColor: logoUrl ? '#FFFFFF' : colors.accentTint,
        borderWidth: logoUrl ? 1 : 0,
        borderColor: colors.border,
        alignItems: 'center',
        justifyContent: 'center',
        overflow: 'hidden',
      }}
    >
      {logoUrl ? (
        <Image
          source={{ uri: logoUrl }}
          resizeMode="contain"
          style={{ width: size * 0.82, height: size * 0.82 }}
          onError={() => setFailed(true)}
        />
      ) : (
        <Text style={{ fontFamily: fonts.display, fontSize: size * 0.36, color: colors.accentInk }} numberOfLines={1}>
          {code.slice(0, 4)}
        </Text>
      )}
    </View>
  );
}

export function BrandRow({ right }: { right?: ReactNode }) {
  const institution = useAuthStore((s) => s.user?.institution);
  const name = institution?.name?.trim() || SCHOOL.name;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
      <BrandMark />
      <AppText variant="heading" style={{ fontSize: 15, flex: 1 }} numberOfLines={1}>
        {name}
      </AppText>
      {right}
    </View>
  );
}

export function OfflineBanner() {
  const { colors } = useTheme();
  return (
    <View
      accessibilityRole="alert"
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        backgroundColor: colors.warnBg,
        borderRadius: 16,
        paddingHorizontal: 14,
        paddingVertical: 10,
      }}
    >
      <Ionicons name="cloud-offline-outline" size={18} color={colors.warnFg} />
      <Text style={{ flex: 1, fontFamily: fonts.medium, fontSize: 13, lineHeight: 18, color: colors.warnFg }}>
        You are offline. Showing saved data until connection returns.
      </Text>
    </View>
  );
}

export function SegmentedControl<T extends string>({ options, value, onChange }: { options: { value: T; label: string }[]; value: T; onChange: (v: T) => void }) {
  const { colors } = useTheme();
  return (
    <View accessibilityRole="tablist" style={{ flexDirection: 'row', backgroundColor: colors.divider, borderRadius: 999, padding: 4 }}>
      {options.map((o) => {
        const active = o.value === value;
        return (
          <PressableScale
            key={o.value}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            onPress={() => !active && onChange(o.value)}
            haptic={active ? false : 'tap'}
            scaleTo={0.98}
            style={{ flex: 1, height: 40, paddingHorizontal: 8, borderRadius: 999, alignItems: 'center', justifyContent: 'center', backgroundColor: active ? colors.card : 'transparent' }}
          >
            <Text
              numberOfLines={1}
              style={{ fontFamily: fonts.semibold, fontSize: 14, color: active ? colors.ink : colors.muted, textAlign: 'center', paddingHorizontal: 4 }}
            >
              {o.label}
            </Text>
          </PressableScale>
        );
      })}
    </View>
  );
}

export function TextField({ label, error, ...rest }: TextInputProps & { label: string; error?: string }) {
  const { colors } = useTheme();
  return (
    <View style={{ gap: 8 }}>
      <Text style={{ fontFamily: fonts.semibold, fontSize: 13, color: colors.muted }}>{label}</Text>
      <TextInput
        {...rest}
        accessibilityLabel={label}
        placeholderTextColor={colors.faint}
        style={{ height: 56, borderRadius: 18, borderWidth: 1, borderColor: error ? colors.badFg : colors.border, backgroundColor: colors.card, paddingHorizontal: 18, fontFamily: fonts.body, fontSize: 16, color: colors.ink }}
      />
      {error ? <Text style={{ fontFamily: fonts.medium, fontSize: 13, color: colors.badFg }}>{error}</Text> : null}
    </View>
  );
}

export function ErrorBanner({ message }: { message: string }) {
  const { colors } = useTheme();
  return (
    <View accessibilityRole="alert" style={{ backgroundColor: colors.badBg, borderRadius: 18, padding: 14 }}>
      <Text style={{ fontFamily: fonts.medium, fontSize: 14, lineHeight: 20, color: colors.badFg }}>{message}</Text>
    </View>
  );
}

export function Loading() {
  const { colors } = useTheme();
  return (
    <View style={{ paddingVertical: 48, alignItems: 'center' }}>
      <ActivityIndicator color={colors.accent} />
    </View>
  );
}

export function Row({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[{ flexDirection: 'row', alignItems: 'center', gap: 14 }, style]}>{children}</View>;
}

const createStyles = ({ colors, shadow }: Theme) =>
  StyleSheet.create({
    card: { backgroundColor: colors.card, borderRadius: radius.card, borderWidth: 1, borderColor: colors.border, padding: 20, ...shadow.card },
  });

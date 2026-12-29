import { useEffect } from 'react';
import { Linking, StyleSheet, Switch, View } from 'react-native';

import { IconTile } from '@teacher/components/icon-tile';
import { Text } from '@teacher/components/ui/text';
import { useT, type TKey } from '@teacher/i18n';
import { PressableScale } from '@teacher/motion/pressable-scale';
import { checkPushPermission, disablePush, registerForPush } from '@teacher/notifications/service';
import { usePushStore } from '@teacher/notifications/push-store';
import { pushStatus, type PushStatus } from '@teacher/notifications/rules';
import { fonts, radius, spacing, useStyles, useTheme, type Theme } from '@teacher/theme';

const STATUS_TEXT: Record<PushStatus, TKey> = {
  on: 'push.status.on',
  off: 'push.status.off',
  busy: 'push.status.busy',
  denied: 'push.status.denied',
  unavailable: 'push.status.unavailable',
  setup: 'push.status.setup',
  failed: 'push.status.failed',
};

/**
 * Me tab: switch push alerts on or off for this phone, with a plain line saying where things stand.
 * The permission prompt only ever appears from the switch (never on its own).
 * Where push cannot work (Expo Go, a browser, no expo-notifications in the build) the switch is off and disabled.
 */
export function PushCard({ userId }: { userId: number }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors, isDark } = useTheme();
  const permission = usePushStore((s) => s.permission);
  const registered = usePushStore((s) => s.registered);
  const busy = usePushStore((s) => s.busy);
  const optedOut = usePushStore((s) => s.optedOut);
  const error = usePushStore((s) => s.error);
  const errorDetail = usePushStore((s) => s.errorDetail);
  const status = pushStatus({ permission, registered, busy, error, optedOut });

  // Pick up a change made in the phone's settings, and the saved on/off choice.
  useEffect(() => {
    void checkPushPermission(userId);
  }, [userId]);

  const onToggle = (next: boolean) => {
    if (next) void registerForPush(userId);
    else void disablePush(userId);
  };

  const unavailable = status === 'unavailable';
  const offTrack = isDark ? '#4A403A' : colors.border;
  const thumb = isDark ? (unavailable ? '#9C918A' : '#F5F2EE') : colors.card;
  return (
    <View style={styles.card}>
      <View style={styles.top}>
        <IconTile icon="notifications" size={36} />
        <Text variant="label" style={styles.title}>
          {t('push.title')}
        </Text>
        <Switch
          accessibilityLabel={t('push.switchLabel')}
          value={status === 'on' || status === 'busy'}
          disabled={unavailable || busy}
          onValueChange={onToggle}
          trackColor={{ false: offTrack, true: colors.accent }}
          thumbColor={thumb}
        />
      </View>
      <Text variant="caption" style={styles.status} accessibilityRole="text">
        {t(STATUS_TEXT[status])}
        {error && errorDetail ? `\n${errorDetail}` : ''}
      </Text>
      {status === 'denied' ? (
        <PressableScale accessibilityRole="button" onPress={() => void Linking.openSettings()} style={styles.link}>
          <Text style={styles.linkText}>{t('push.openSettings')}</Text>
        </PressableScale>
      ) : null}
    </View>
  );
}

const createStyles = ({ colors, shadow }: Theme) =>
  StyleSheet.create({
    card: { gap: spacing.sm, padding: spacing.lg, backgroundColor: colors.card, borderRadius: radius.card, ...shadow.card },
    top: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
    title: { flex: 1 },
    status: { lineHeight: 19 },
    link: { alignSelf: 'flex-start', minHeight: 44, justifyContent: 'center' },
    linkText: { ...fonts.semibold, fontSize: 14, color: colors.accentInk },
  });

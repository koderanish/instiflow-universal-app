import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { FadeInUp, FadeOutUp, ReduceMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useT } from '@teacher/i18n';
import { useConnectivityStore } from '@teacher/lib/connectivity';
import { fonts, useStyles, type Theme } from '@teacher/theme';

const enter = FadeInUp.duration(220).reduceMotion(ReduceMotion.System);
const leave = FadeOutUp.duration(160).reduceMotion(ReduceMotion.System);

/**
 * Slim bar shown while the app cannot reach the server. Cached data stays visible underneath.
 * Driven by `useConnectivityStore` (fed by failed and successful queries), not by NetInfo.
 */
export function OfflineBanner() {
  const offline = useConnectivityStore((s) => s.offline);
  const insets = useSafeAreaInsets();
  const t = useT();
  const styles = useStyles(createStyles);
  if (!offline) return null;
  return (
    <Animated.View
      entering={enter}
      exiting={leave}
      accessibilityRole="alert"
      accessibilityLiveRegion="polite"
      style={[styles.bar, { paddingTop: insets.top + 10 }]}
    >
      <Ionicons name="cloud-offline-outline" size={16} color={styles.icon.color} />
      <View style={styles.copy}>
        <Text style={styles.title}>{t('offline.title')}</Text>
        <Text style={styles.message}>{t('offline.message')}</Text>
      </View>
    </Animated.View>
  );
}

const createStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    bar: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 20, paddingBottom: 10, backgroundColor: colors.warnBg },
    icon: { color: colors.warnFg },
    copy: { flex: 1 },
    title: { ...fonts.semibold, fontSize: 13, color: colors.warnFg },
    message: { ...fonts.body, fontSize: 12, color: colors.warnFg, marginTop: 1 },
  });

import { DMSerifDisplay_400Regular } from '@expo-google-fonts/dm-serif-display';
import {
  HankenGrotesk_400Regular,
  HankenGrotesk_500Medium,
  HankenGrotesk_600SemiBold,
  HankenGrotesk_700Bold,
  useFonts,
} from '@expo-google-fonts/hanken-grotesk';
import { Redirect, Stack, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { ActivityIndicator, AppState, StyleSheet, View } from 'react-native';

import { getAvailableRoles } from '@shared/auth/roles';
import { useAuthStore } from '@shared/stores/auth-store';
import { useBrandingStore } from '@parent/branding';
import { OfflineBanner } from '@parent/components/offline-banner';
import { I18nProvider } from '@parent/i18n';
import { usePushWiring } from '@parent/notifications/use-push-wiring';
import { AppProviders } from '@parent/providers/query-provider';
import { usePrefsStore } from '@parent/stores/prefs-store';
import { ThemeProvider, useTheme } from '@parent/theme';

/** Parent experience: its own fonts, theme, branding, first-run tips and push wiring. */
export default function ParentAppLayout() {
  return (
    <ThemeProvider>
      <I18nProvider>
        <AppProviders>
          <ParentShell />
        </AppProviders>
      </I18nProvider>
    </ThemeProvider>
  );
}

function ParentShell() {
  const [fontsLoaded] = useFonts({
    HankenGrotesk_400Regular,
    HankenGrotesk_500Medium,
    HankenGrotesk_600SemiBold,
    HankenGrotesk_700Bold,
    DMSerifDisplay_400Regular,
  });
  const { colors, isDark } = useTheme();
  const status = useAuthStore((state) => state.status);
  const user = useAuthStore((state) => state.user);
  const prefsReady = usePrefsStore((state) => state.hydrated);
  const tipsSeen = usePrefsStore((state) => state.tipsSeen);
  const restorePrefs = usePrefsStore((state) => state.restore);
  const brandingReady = useBrandingStore((state) => state.hydrated);
  const restoreBranding = useBrandingStore((state) => state.restore);
  const refreshBranding = useBrandingStore((state) => state.refresh);
  const refreshParentBranding = useBrandingStore((state) => state.refreshForParent);
  const segments = useSegments();
  const lastSegment = (segments as readonly string[])[segments.length - 1];
  const onTips = lastSegment === 'tips';
  const onChangePassword = lastSegment === 'change-password';

  useEffect(() => {
    void restorePrefs();
  }, [restorePrefs]);

  const signedInParent = status === 'authenticated' && getAvailableRoles(user).includes('parent');

  useEffect(() => {
    void restoreBranding().then(() => (signedInParent ? refreshParentBranding() : refreshBranding()));
  }, [restoreBranding, refreshBranding, refreshParentBranding, signedInParent]);

  useEffect(() => {
    if (signedInParent) void refreshParentBranding();
  }, [signedInParent, refreshParentBranding]);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (next) => {
      if (next !== 'active') return;
      if (signedInParent) void refreshParentBranding();
      else void refreshBranding();
    });
    return () => sub.remove();
  }, [refreshBranding, refreshParentBranding, signedInParent]);

  usePushWiring(signedInParent && tipsSeen && !user?.must_change_password);

  if (!fontsLoaded) return null;

  const loading = (
    <View style={[styles.loading, { backgroundColor: colors.bg }]}>
      <ActivityIndicator size="large" color={colors.accent} />
    </View>
  );

  if (status === 'idle' || status === 'restoring') return loading;
  if (status === 'unauthenticated' || !user) return <Redirect href="/login" />;
  if (!getAvailableRoles(user).includes('parent')) return <Redirect href="/" />;
  if (!prefsReady || !brandingReady) return loading;
  if (user.must_change_password && !onChangePassword) {
    return <Redirect href="/parent/(app)/change-password" />;
  }
  if (!tipsSeen && !onTips) return <Redirect href="/parent/(app)/tips" />;

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <OfflineBanner />
      <Stack
        screenOptions={{
          headerShown: false,
          animation: 'slide_from_right',
          animationDuration: 260,
          contentStyle: { backgroundColor: colors.bg },
          gestureEnabled: true,
          fullScreenGestureEnabled: true,
        }}
      >
        <Stack.Screen name="(tabs)" options={{ animation: 'fade' }} />
        <Stack.Screen name="leave" options={{ animation: 'slide_from_bottom' }} />
        <Stack.Screen name="change-password" options={{ animation: 'slide_from_bottom' }} />
        <Stack.Screen
          name="bus-map"
          options={{ gestureEnabled: false, fullScreenGestureEnabled: false }}
        />
        <Stack.Screen name="tips" options={{ animation: 'fade', gestureEnabled: false }} />
      </Stack>
    </View>
  );
}

const styles = StyleSheet.create({
  loading: { flex: 1, alignItems: 'center', justifyContent: 'center' },
});

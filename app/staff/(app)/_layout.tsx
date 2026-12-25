import { useEffect } from 'react';
import { DMSerifDisplay_400Regular } from '@expo-google-fonts/dm-serif-display';
import {
  HankenGrotesk_400Regular,
  HankenGrotesk_500Medium,
  HankenGrotesk_600SemiBold,
  HankenGrotesk_700Bold,
  useFonts,
} from '@expo-google-fonts/hanken-grotesk';
import { QueryClientProvider } from '@tanstack/react-query';
import { Redirect, Tabs } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { getAvailableRoles } from '@shared/auth/roles';
import { useAuthStore } from '@shared/stores/auth-store';
import { TabBar } from '@staff/components/tab-bar';
import { isDriver } from '@staff/lib/roles';
import { queryClient } from '@staff/lib/query-client';
import { ThemeProvider, useTheme } from '@staff/theme';
import { usePrefsStore } from '@teacher/stores/prefs-store';

/** Staff experience: themed shell with driver trip tracking, shared prefs, and staff tabs. */
export default function StaffAppLayout() {
  return (
    <ThemeProvider>
      <QueryClientProvider client={queryClient}>
        <StaffShell />
      </QueryClientProvider>
    </ThemeProvider>
  );
}

function StaffShell() {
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
  const restorePrefs = usePrefsStore((state) => state.restore);

  useEffect(() => {
    void restorePrefs();
  }, [restorePrefs]);

  if (!fontsLoaded) return null;

  if (status === 'idle' || status === 'restoring') {
    return (
      <View style={[styles.loading, { backgroundColor: colors.bg }]}>
        <ActivityIndicator size="large" color={colors.accent} />
      </View>
    );
  }

  if (status === 'unauthenticated' || !user) {
    return <Redirect href="/login" />;
  }

  if (!getAvailableRoles(user).includes('staff')) {
    return <Redirect href="/" />;
  }

  const driver = isDriver(user);

  return (
    <>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <Tabs tabBar={(props) => <TabBar {...props} />} screenOptions={{ headerShown: false }}>
        <Tabs.Screen name="index" />
        <Tabs.Screen name="trip" options={driver ? undefined : { href: null }} />
        <Tabs.Screen name="attendance" />
        <Tabs.Screen name="profile" />
        <Tabs.Screen name="my-pay" options={{ href: null }} />
        <Tabs.Screen name="change-password" options={{ href: null }} />
      </Tabs>
    </>
  );
}

const styles = StyleSheet.create({
  loading: { flex: 1, alignItems: 'center', justifyContent: 'center' },
});

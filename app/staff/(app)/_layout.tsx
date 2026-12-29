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
import { Redirect, Tabs, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { getAvailableRoles, STAFF_SHELL_ROLES, type AppRole } from '@shared/auth/roles';
import { useAuthStore } from '@shared/stores/auth-store';
import { TabBar } from '@staff/components/tab-bar';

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
  const segments = useSegments();
  const onChangePassword =
    (segments as readonly string[])[segments.length - 1] === 'change-password';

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

  const available = getAvailableRoles(user);
  const shellRoles = STAFF_SHELL_ROLES.filter((role) => available.includes(role));
  if (shellRoles.length === 0) {
    return <Redirect href="/" />;
  }

  if (user.must_change_password && !onChangePassword) {
    return <Redirect href="/staff/(app)/change-password" />;
  }

  const driver = shellRoles.includes('driver');

  // Deep-link guard: each role home's screens stay with that role.
  const screen = segments[segments.length - 1] ?? '';
  const screenRoles: Record<string, AppRole[]> = {
    trip: ['driver'],
    'vehicle-issues': ['driver', 'bus_attendant'],
    'emergency-contacts': ['driver', 'bus_attendant'],
    'my-bus': ['bus_attendant'],
    'bus-students': ['bus_attendant'],
    boarding: ['bus_attendant'],
    'drop-off': ['bus_attendant'],
    'safety-report': ['bus_attendant', 'driver'],
    'support-tasks': ['support'],
    'support-reports': ['support'],
  };
  const allowedForScreen = screenRoles[screen];
  if (allowedForScreen && !allowedForScreen.some((role) => shellRoles.includes(role))) {
    return <Redirect href="/staff/(app)" />;
  }
  // Bus-attendant-only and support-only accounts have no payroll duty
  // wallet/list; deep links bounce home. Support duties live on
  // support-tasks, guarded above to the support role only.
  if (
    screen === 'my-duties' &&
    (shellRoles.includes('bus_attendant') || shellRoles.includes('support')) &&
    !shellRoles.some((role) => role === 'driver' || role === 'staff')
  ) {
    return <Redirect href="/staff/(app)" />;
  }

  return (
    <>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <Tabs
        tabBar={user.must_change_password ? () => null : (props) => <TabBar {...props} />}
        screenOptions={{ headerShown: false }}
      >
        <Tabs.Screen name="index" />
        <Tabs.Screen name="trip" options={driver ? undefined : { href: null }} />
        <Tabs.Screen name="attendance" />
        <Tabs.Screen name="profile" />
        <Tabs.Screen name="my-pay" options={{ href: null }} />
        <Tabs.Screen name="my-duties" options={{ href: null }} />
        <Tabs.Screen name="change-password" options={{ href: null }} />
        <Tabs.Screen name="my-bus" options={{ href: null }} />
        <Tabs.Screen name="bus-students" options={{ href: null }} />
        <Tabs.Screen name="boarding" options={{ href: null }} />
        <Tabs.Screen name="drop-off" options={{ href: null }} />
        <Tabs.Screen name="safety-report" options={{ href: null }} />
        <Tabs.Screen name="support-tasks" options={{ href: null }} />
        <Tabs.Screen name="support-reports" options={{ href: null }} />
        <Tabs.Screen name="vehicle-issues" options={{ href: null }} />
        <Tabs.Screen name="emergency-contacts" options={{ href: null }} />
        <Tabs.Screen name="my-leave" options={{ href: null }} />
        <Tabs.Screen name="notices" options={{ href: null }} />
        <Tabs.Screen name="my-qr" options={{ href: null }} />
        <Tabs.Screen name="scan-staff" options={{ href: null }} />
      </Tabs>
    </>
  );
}

const styles = StyleSheet.create({
  loading: { flex: 1, alignItems: 'center', justifyContent: 'center' },
});

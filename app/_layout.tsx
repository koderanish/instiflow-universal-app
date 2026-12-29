import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

// The background location task must be defined at app start, before the OS can wake the app for a fix.
import '@staff/tracking/task';

import { SigningOutOverlay } from '@shared/components/signing-out-overlay';
import { useSharedPushWiring } from '@shared/notifications/use-push-wiring';
import { useAuthStore } from '@shared/stores/auth-store';

export default function RootLayout() {
  const restoreSession = useAuthStore((state) => state.restoreSession);
  // Push registration for every role on login / restore / role switch.
  useSharedPushWiring();

  useEffect(() => {
    void restoreSession();
  }, [restoreSession]);

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <StatusBar style="dark" />
        <Stack screenOptions={{ headerShown: false }} />
        <SigningOutOverlay />
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

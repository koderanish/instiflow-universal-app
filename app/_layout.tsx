import { Stack } from 'expo-router';
import * as Updates from 'expo-updates';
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
    // fallbackToCacheTimeout is 0, so a downloaded OTA normally applies only
    // on the next launch. Check/fetch/reload once so a fix (e.g. login
    // branding) is live in the same session the user opens the app.
    if (!__DEV__ && Updates.isEnabled) {
      void (async () => {
        try {
          const check = await Updates.checkForUpdateAsync();
          if (!check.isAvailable) return;
          await Updates.fetchUpdateAsync();
          await Updates.reloadAsync();
        } catch {
          // Offline or no update: keep running the current bundle.
        }
      })();
    }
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

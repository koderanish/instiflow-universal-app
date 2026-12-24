import { Redirect, Stack } from 'expo-router';
import { useEffect } from 'react';

import { useAuthStore } from '@shared/stores/auth-store';
import { FullScreenLoading } from '@teacher/components/ui/loading-state';
import { I18nProvider } from '@teacher/i18n';
import { AppProviders } from '@teacher/providers/query-provider';
import { usePrefsStore as useTeacherPrefsStore } from '@teacher/stores/prefs-store';
import { ThemeProvider } from '@teacher/theme';

/**
 * Sign-in is shared by every role. The teacher design system is the neutral entry
 * surface; once signed in, the role layout takes over with its own theme.
 */
export default function AuthLayout() {
  const restorePrefs = useTeacherPrefsStore((state) => state.restore);

  useEffect(() => {
    void restorePrefs();
  }, [restorePrefs]);

  return (
    <ThemeProvider>
      <I18nProvider>
        <AppProviders>
          <AuthShell />
        </AppProviders>
      </I18nProvider>
    </ThemeProvider>
  );
}

function AuthShell() {
  const status = useAuthStore((state) => state.status);

  if (status === 'idle' || status === 'restoring') {
    return <FullScreenLoading />;
  }

  if (status === 'authenticated') {
    return <Redirect href="/" />;
  }

  return <Stack screenOptions={{ headerShown: false }} />;
}

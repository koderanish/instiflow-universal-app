import { useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Stack, Redirect, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';

import { getAvailableRoles } from '@shared/auth/roles';
import { useAuthStore } from '@shared/stores/auth-store';
import { ScreenThemeBoundary } from '@teacher/components/screen-theme-boundary';
import { FullScreenLoading } from '@teacher/components/ui/loading-state';
import { queryKeys } from '@teacher/constants/query-keys';
import { useAttendanceQueueStore } from '@teacher/features/attendance/offline-queue';
import { I18nProvider } from '@teacher/i18n';
import { useConnectivityStore } from '@teacher/lib/connectivity';
import { usePushWiring } from '@teacher/notifications/use-push-wiring';
import { AppProviders } from '@teacher/providers/query-provider';
import { usePrefsStore } from '@teacher/stores/prefs-store';
import { isThemedRoute, lightPalette, ThemeProvider, useTheme } from '@teacher/theme';

/** Teacher experience: providers, role guard and push wiring live here so they only run in this role. */
export default function TeacherAppLayout() {
  return (
    <ThemeProvider>
      <I18nProvider>
        <AppProviders>
          <TeacherShell />
        </AppProviders>
      </I18nProvider>
    </ThemeProvider>
  );
}

function TeacherShell() {
  const status = useAuthStore((state) => state.status);
  const user = useAuthStore((state) => state.user);
  const restorePrefs = usePrefsStore((state) => state.restore);
  const prefsReady = usePrefsStore((state) => state.hydrated);
  const queryClient = useQueryClient();
  const offline = useConnectivityStore((state) => state.offline);
  const queuedCount = useAttendanceQueueStore((state) => state.items.length);
  const hydrateQueue = useAttendanceQueueStore((state) => state.hydrate);
  const flushQueue = useAttendanceQueueStore((state) => state.flush);
  const { colors, isDark } = useTheme();
  const segments = useSegments();
  const onChangePassword = (segments as readonly string[])[segments.length - 1] === 'change-password';

  useEffect(() => {
    void restorePrefs();
  }, [restorePrefs]);

  const signedInAsTeacher =
    status === 'authenticated' && getAvailableRoles(user).includes('teacher');
  usePushWiring(signedInAsTeacher && !user?.must_change_password, user?.id ?? null);

  useEffect(() => {
    if (!signedInAsTeacher) return;
    void hydrateQueue();
  }, [signedInAsTeacher, hydrateQueue]);

  useEffect(() => {
    if (!signedInAsTeacher || user?.must_change_password || offline || queuedCount === 0) return;
    void flushQueue().then(({ syncedItems }) => {
      for (const item of syncedItems) {
        void queryClient.invalidateQueries({
          queryKey: queryKeys.attendance.day(item.classId, item.iso, item.sectionId),
        });
        void queryClient.invalidateQueries({ queryKey: queryKeys.attendance.taken(item.iso) });
      }
    });
  }, [signedInAsTeacher, user?.must_change_password, offline, queuedCount, flushQueue, queryClient]);

  if (status === 'idle' || status === 'restoring') {
    return <FullScreenLoading />;
  }

  if (status === 'unauthenticated' || !user) {
    return <Redirect href="/login" />;
  }

  if (!getAvailableRoles(user).includes('teacher')) {
    return <Redirect href="/" />;
  }

  if (!prefsReady) {
    return <FullScreenLoading />;
  }

  if (user.must_change_password && !onChangePassword) {
    return <Redirect href="/teacher/(app)/change-password" />;
  }

  return (
    <>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <Stack
        screenLayout={({ route, children }) => (
          <ScreenThemeBoundary routeName={route.name}>{children}</ScreenThemeBoundary>
        )}
        screenOptions={({ route }) => ({
          headerShown: false,
          contentStyle: {
            backgroundColor: isThemedRoute(route.name) ? colors.bg : lightPalette.bg,
          },
        })}
      />
    </>
  );
}

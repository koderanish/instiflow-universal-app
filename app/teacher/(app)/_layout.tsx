import { useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Stack, Redirect, useRouter, useSegments } from 'expo-router';
import { View } from 'react-native';
import { StatusBar } from 'expo-status-bar';

import { getAvailableRoles } from '@shared/auth/roles';
import { useAuthStore } from '@shared/stores/auth-store';
import { canUseTeacherFeature, teacherFeatureForSegments } from '@teacher/access';
import { ScreenThemeBoundary } from '@teacher/components/screen-theme-boundary';
import { EmptyState } from '@teacher/components/ui/empty-state';
import { FullScreenLoading } from '@teacher/components/ui/loading-state';
import { queryKeys } from '@teacher/constants/query-keys';
import { queueOwnerOf, useAttendanceQueueStore } from '@teacher/features/attendance/offline-queue';
import { I18nProvider, useT } from '@teacher/i18n';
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
  const router = useRouter();
  const t = useT();
  const queuedCount = useAttendanceQueueStore(
    (state) => state.items.filter((item) => item.status === 'pending').length,
  );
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

  const queueOwner = queueOwnerOf(user);
  const queueOwnerKey = queueOwner ? `${queueOwner.institutionId}:${queueOwner.userId}` : null;

  useEffect(() => {
    if (!signedInAsTeacher) return;
    void hydrateQueue(queueOwnerOf(user));
    // queueOwnerKey stands in for the owner object identity.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signedInAsTeacher, queueOwnerKey, hydrateQueue]);

  useEffect(() => {
    if (!signedInAsTeacher || user?.must_change_password || offline || queuedCount === 0) return;
    void flushQueue(queueOwnerOf(user)).then(({ syncedItems }) => {
      for (const item of syncedItems) {
        void queryClient.invalidateQueries({
          queryKey: queryKeys.attendance.day(item.classId, item.iso, item.sectionId),
        });
        void queryClient.invalidateQueries({ queryKey: queryKeys.attendance.taken(item.iso) });
      }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signedInAsTeacher, user?.must_change_password, queueOwnerKey, offline, queuedCount, flushQueue, queryClient]);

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

  // Permission guard for every teacher route, deep links included. A clear
  // message with a way back, never a silent bounce or a dead screen.
  const feature = teacherFeatureForSegments(segments as readonly string[]);
  if (feature && !canUseTeacherFeature(user, feature)) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg, justifyContent: 'center' }}>
        <StatusBar style={isDark ? 'light' : 'dark'} />
        <EmptyState
          icon="lock-closed-outline"
          title={t('common.noAccessTitle')}
          message={t('common.noAccessMessage')}
          actionLabel={t('common.goToday')}
          onAction={() => router.replace('/teacher/(app)/(tabs)')}
        />
      </View>
    );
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

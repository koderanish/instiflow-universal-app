import { Redirect, Stack, useSegments, type Href } from 'expo-router';
import { StatusBar } from 'expo-status-bar';

import { canOpenModule } from '@admin/modules';
import { usePreviewStore } from '@admin/preview-store';
import { hasAnyPermission, hasPermission } from '@shared/auth/permissions';
import { getAvailableRoles } from '@shared/auth/roles';
import { useAuthStore } from '@shared/stores/auth-store';
import { FullScreenLoading } from '@teacher/components/ui/loading-state';
import { I18nProvider } from '@teacher/i18n';
import { AppProviders } from '@teacher/providers/query-provider';
import { lightPalette, ThemeProvider, useTheme } from '@teacher/theme';

/**
 * Admin experience: the whole school in the app, same UI family as Teacher.
 * Admin sees everything; office roles (principal, accountant, clerk, custom)
 * enter the same shell with menus and deep links filtered by permission and
 * bought modules. Role preview locks navigation to the preview screen so no
 * write can happen while previewing another role.
 */

/** Deep-link permission for write screens outside the module registry. */
const SCREEN_PERMISSIONS: Record<string, readonly string[]> = {
  admission: ['students.create', 'admissions.create', 'students.manage', 'admissions.manage'],
  collect: ['finance.collect', 'finance.manage', 'finance.edit'],
  'send-update': ['communication.send', 'communication.manage', 'communication.create'],
  chat: ['communication.view'],
  'scan-staff': ['staff_attendance.scan'],
  preview: ['roles.view', 'staff.view', 'settings.view'],
};
export default function AdminAppLayout() {
  return (
    <ThemeProvider>
      <I18nProvider>
        <AppProviders>
          <AdminShell />
        </AppProviders>
      </I18nProvider>
    </ThemeProvider>
  );
}

function AdminShell() {
  const status = useAuthStore((state) => state.status);
  const user = useAuthStore((state) => state.user);
  const { colors, isDark } = useTheme();
  const segments = useSegments() as readonly string[];
  const previewTarget = usePreviewStore((state) => state.preview);
  const previewOwnerId = usePreviewStore((state) => state.ownerId);
  const preview =
    previewTarget && (previewOwnerId === null || previewOwnerId === String(user?.id ?? ''))
      ? previewTarget
      : null;
  const onChangePassword = segments[segments.length - 1] === 'change-password';
  const isAdmin = getAvailableRoles(user).includes('admin');

  if (status === 'idle' || status === 'restoring') {
    return <FullScreenLoading />;
  }
  if (status === 'unauthenticated' || !user) {
    return <Redirect href="/login" />;
  }
  const available = getAvailableRoles(user);
  if (!available.includes('admin') && !available.includes('office')) {
    return <Redirect href="/" />;
  }
  if (user.must_change_password && !onChangePassword) {
    return <Redirect href={'/admin/(app)/change-password' as Href} />;
  }

  // Role preview is read-only and admin-only: stay on the preview screen
  // until Exit preview is tapped.
  const onPreview = segments.includes('preview');
  if (preview && !onPreview) {
    return <Redirect href={'/admin/(app)/preview' as Href} />;
  }
  if (onPreview && !isAdmin && !hasAnyPermission(user, SCREEN_PERMISSIONS.preview ?? [])) {
    return <Redirect href={'/admin/(app)/(tabs)/more' as Href} />;
  }

  // Deep-link guard: module routes and write screens check permission +
  // bought module, not just menu visibility.
  const moduleIndex = segments.indexOf('module');
  if (moduleIndex >= 0 && !canOpenModule(user, segments[moduleIndex + 1])) {
    return <Redirect href={'/admin/(app)/(tabs)/more' as Href} />;
  }
  for (const [screen, permissions] of Object.entries(SCREEN_PERMISSIONS)) {
    if (screen !== 'preview' && segments.includes(screen) && !hasAnyPermission(user, permissions)) {
      return <Redirect href={'/admin/(app)/(tabs)/more' as Href} />;
    }
  }
  if (segments.includes('students') && !hasPermission(user, 'students.view')) {
    return <Redirect href={'/admin/(app)/(tabs)/more' as Href} />;
  }
  if (
    segments.includes('finance') &&
    !hasAnyPermission(user, ['finance.view', 'finance.collect', 'finance.manage'])
  ) {
    return <Redirect href={'/admin/(app)/(tabs)/more' as Href} />;
  }

  return (
    <>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: colors.bg ?? lightPalette.bg },
        }}
      />
    </>
  );
}

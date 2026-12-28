import { Redirect, Stack, useSegments, type Href } from 'expo-router';
import { StatusBar } from 'expo-status-bar';

import { usePreviewStore } from '@admin/preview-store';
import { hasAnyPermission, hasPermission } from '@shared/auth/permissions';
import { getAvailableRoles } from '@shared/auth/roles';
import { useAuthStore } from '@shared/stores/auth-store';
import { FullScreenLoading } from '@teacher/components/ui/loading-state';
import { I18nProvider } from '@teacher/i18n';
import { AppProviders } from '@teacher/providers/query-provider';
import { lightPalette, ThemeProvider, useTheme } from '@teacher/theme';
import { ADMIN_PATHS } from '@admin/navigation';
import { canDisplayAttendanceQr } from '@staff/lib/attendance-qr';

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
  collect: ['finance.collect', 'finance.manage', 'finance.edit', 'finance.create'],
  'send-update': ['communication.send', 'communication.manage', 'communication.create', 'communication.edit'],
  chat: ['communication.view'],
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
    return <Redirect href={ADMIN_PATHS.changePassword as Href} />;
  }

  // Role preview is read-only and admin-only: stay on the preview screen
  // until Exit preview is tapped.
  const onPreview = segments.includes('preview');
  if (preview && !onPreview) {
    return <Redirect href={ADMIN_PATHS.preview as Href} />;
  }
  if (onPreview && !isAdmin && !hasAnyPermission(user, SCREEN_PERMISSIONS.preview ?? [])) {
    return <Redirect href={ADMIN_PATHS.more as Href} />;
  }

  // Deep-link guard: module routes and write screens check permission +
  // bought module, not just menu visibility.
  // Module routes render their own clear no-access screen (see
  // module/[key].tsx) instead of silently bouncing to another tab.
  // Exact route matching only: segments are file names ('[key]' for a
  // dynamic route), so includes() would match unrelated screens and
  // bounce taps. Module routes check themselves and show no-access.
  const leaf = segments[segments.length - 1];
  const parent = segments[segments.length - 2];
  if ((leaf === 'display-qr' || leaf === 'my-qr' || leaf === 'school-location') && !canDisplayAttendanceQr(user)) {
    return <Redirect href={ADMIN_PATHS.more as Href} />;
  }
  for (const [screen, permissions] of Object.entries(SCREEN_PERMISSIONS)) {
    const onScreen = screen === 'chat' ? parent === 'chat' : leaf === screen;
    if (screen !== 'preview' && onScreen && !hasAnyPermission(user, permissions)) {
      return <Redirect href={ADMIN_PATHS.more as Href} />;
    }
  }
  if (leaf === 'students' && parent === '(tabs)' && !hasPermission(user, 'students.view')) {
    return <Redirect href={ADMIN_PATHS.more as Href} />;
  }
  if (
    leaf === 'finance' &&
    parent === '(tabs)' &&
    !hasAnyPermission(user, ['finance.view', 'finance.collect', 'finance.manage'])
  ) {
    return <Redirect href={ADMIN_PATHS.more as Href} />;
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

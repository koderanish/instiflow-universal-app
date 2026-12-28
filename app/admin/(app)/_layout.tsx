import { Redirect, Stack, useSegments, type Href } from 'expo-router';
import { StatusBar } from 'expo-status-bar';

import { getAvailableRoles } from '@shared/auth/roles';
import { useAuthStore } from '@shared/stores/auth-store';
import { FullScreenLoading } from '@teacher/components/ui/loading-state';
import { I18nProvider } from '@teacher/i18n';
import { AppProviders } from '@teacher/providers/query-provider';
import { lightPalette, ThemeProvider, useTheme } from '@teacher/theme';

/**
 * Admin experience: the whole school in the app, same UI family as Teacher.
 * Guard is role-based today; module-level RBAC filtering builds on the
 * registry in src/admin/modules.ts without changing this shell.
 */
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
  const segments = useSegments();
  const onChangePassword = (segments as readonly string[])[segments.length - 1] === 'change-password';

  if (status === 'idle' || status === 'restoring') {
    return <FullScreenLoading />;
  }
  if (status === 'unauthenticated' || !user) {
    return <Redirect href="/login" />;
  }
  if (!getAvailableRoles(user).includes('admin')) {
    return <Redirect href="/" />;
  }
  if (user.must_change_password && !onChangePassword) {
    return <Redirect href={"/admin/(app)/change-password" as Href} />;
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

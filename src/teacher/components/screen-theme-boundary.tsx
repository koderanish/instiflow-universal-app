import { StatusBar } from 'expo-status-bar';
import type { PropsWithChildren } from 'react';

import { isThemedRoute, ThemeScope, useTheme } from '@teacher/theme';

function ThemedStatusBar() {
  const { isDark } = useTheme();
  return <StatusBar style={isDark ? 'light' : 'dark'} />;
}

/**
 * Wraps a screen so it only follows dark mode when its code has been converted to the theme hooks
 * (see THEMED_ROUTES in src/theme/themed-routes.ts). Screens that still use the legacy light-only `palette`
 * are pinned to the light theme, together with the shared kit components and the status bar they render.
 * Used as `screenLayout` by the (app) stack and the tabs navigator.
 */
export function ScreenThemeBoundary({ routeName, children }: PropsWithChildren<{ routeName: string }>) {
  return (
    <ThemeScope force={isThemedRoute(routeName) ? undefined : 'light'}>
      <ThemedStatusBar />
      {children}
    </ThemeScope>
  );
}

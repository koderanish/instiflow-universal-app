import { createContext, useContext, useEffect, useMemo, type PropsWithChildren } from 'react';
import { AppState, useColorScheme } from 'react-native';

import { useBrandingStore } from '@parent/branding/store';

import { SCHOOL } from '@staff/config/school';
import { usePrefsStore } from '@teacher/stores/prefs-store';

import { makeDarkPalette, makeLightPalette, makeShadows, type Palette, type Shadows } from './palette';

export type Theme = {
  scheme: 'light' | 'dark';
  isDark: boolean;
  colors: Palette;
  shadow: Shadows;
};

const defaultTheme: Theme = {
  scheme: 'light',
  isDark: false,
  colors: makeLightPalette(SCHOOL.accent),
  shadow: makeShadows(false),
};

const ThemeContext = createContext<Theme>(defaultTheme);

/** Follows the shared System / Light / Dark appearance preference persisted across Staff and Teacher. */
export function ThemeProvider({ children }: PropsWithChildren) {
  const systemScheme = useColorScheme();
  const pref = usePrefsStore((state) => state.themeMode);
  const accent = useBrandingStore((state) => state.branding.accent);
  const restoreBranding = useBrandingStore((state) => state.restore);
  const refreshBranding = useBrandingStore((state) => state.refresh);

  useEffect(() => {
    void restoreBranding().then(() => refreshBranding());
    const sub = AppState.addEventListener('change', (next) => {
      if (next === 'active') void refreshBranding();
    });
    return () => sub.remove();
  }, [restoreBranding, refreshBranding]);

  const theme = useMemo<Theme>(() => {
    const scheme: 'light' | 'dark' =
      pref === 'dark' ? 'dark' : pref === 'light' ? 'light' : systemScheme === 'dark' ? 'dark' : 'light';
    const isDark = scheme === 'dark';
    return {
      scheme,
      isDark,
      colors: isDark ? makeDarkPalette(accent) : makeLightPalette(accent),
      shadow: makeShadows(isDark),
    };
  }, [pref, systemScheme, accent]);

  return <ThemeContext.Provider value={theme}>{children}</ThemeContext.Provider>;
}

export const useTheme = (): Theme => useContext(ThemeContext);

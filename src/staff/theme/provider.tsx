import { createContext, useContext, useMemo, type PropsWithChildren } from 'react';
import { useColorScheme } from 'react-native';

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

  const theme = useMemo<Theme>(() => {
    const scheme: 'light' | 'dark' =
      pref === 'dark' ? 'dark' : pref === 'light' ? 'light' : systemScheme === 'dark' ? 'dark' : 'light';
    const isDark = scheme === 'dark';
    return {
      scheme,
      isDark,
      colors: isDark ? makeDarkPalette(SCHOOL.accent) : makeLightPalette(SCHOOL.accent),
      shadow: makeShadows(isDark),
    };
  }, [pref, systemScheme]);

  return <ThemeContext.Provider value={theme}>{children}</ThemeContext.Provider>;
}

export const useTheme = (): Theme => useContext(ThemeContext);

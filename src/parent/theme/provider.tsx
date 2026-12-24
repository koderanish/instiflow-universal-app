import { createContext, useContext, useMemo, type PropsWithChildren } from 'react';
import { useColorScheme } from 'react-native';

import { SCHOOL } from '@parent/config/school';

import type { ThemeMode } from '@parent/lib/prefs';
import { usePrefsStore } from '@parent/stores/prefs-store';

import { useBrandingStore } from '@parent/branding/store';

import { makeDarkPalette, makeLightPalette, makeShadows, type Palette, type Shadows } from './palette';

export type Theme = {
  scheme: 'light' | 'dark';
  isDark: boolean;
  /** The parent's choice: follow the phone, or force light or dark. */
  mode: ThemeMode;
  colors: Palette;
  shadow: Shadows;
};

export const resolveScheme = (mode: ThemeMode, system: string | null | undefined): 'light' | 'dark' =>
  mode === 'system' ? (system === 'dark' ? 'dark' : 'light') : mode;

export const buildTheme = (mode: ThemeMode, system: string | null | undefined, accent: string = SCHOOL.accent): Theme => {
  const scheme = resolveScheme(mode, system);
  const isDark = scheme === 'dark';
  return { scheme, isDark, mode, colors: isDark ? makeDarkPalette(accent) : makeLightPalette(accent), shadow: makeShadows(isDark) };
};

const ThemeContext = createContext<Theme>(buildTheme('light', 'light'));

export function ThemeProvider({ children }: PropsWithChildren) {
  const system = useColorScheme();
  const mode = usePrefsStore((s) => s.themeMode);
  const accent = useBrandingStore((s) => s.branding.accent);
  const theme = useMemo(() => buildTheme(mode, system, accent), [mode, system, accent]);
  return <ThemeContext.Provider value={theme}>{children}</ThemeContext.Provider>;
}

export const useTheme = (): Theme => useContext(ThemeContext);

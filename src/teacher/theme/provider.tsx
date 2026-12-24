import { createContext, useContext, useMemo, type PropsWithChildren } from 'react';
import { useColorScheme } from 'react-native';

import { DEFAULT_ACCENT } from '../branding/rules';
import { useSchool } from '../branding/use-school';
import type { ThemeMode } from '../lib/prefs';
import { usePrefsStore } from '../stores/prefs-store';

import { makeDarkPalette, makeLightPalette, makeShadows, type Palette, type Shadows } from './palette';

export type Theme = {
  scheme: 'light' | 'dark';
  isDark: boolean;
  /** The teacher's choice: follow the phone, or force light or dark. */
  mode: ThemeMode;
  colors: Palette;
  shadow: Shadows;
};

export const resolveScheme = (mode: ThemeMode, system: string | null | undefined): 'light' | 'dark' =>
  mode === 'system' ? (system === 'dark' ? 'dark' : 'light') : mode;

export const buildTheme = (mode: ThemeMode, system: string | null | undefined, accent: string = DEFAULT_ACCENT): Theme => {
  const scheme = resolveScheme(mode, system);
  const isDark = scheme === 'dark';
  return { scheme, isDark, mode, colors: isDark ? makeDarkPalette(accent) : makeLightPalette(accent), shadow: makeShadows(isDark) };
};

export const ThemeContext = createContext<Theme>(buildTheme('light', 'light'));

/** Follows the phone's colour scheme unless the teacher chose otherwise, and wears the school's accent. */
export function ThemeProvider({ children }: PropsWithChildren) {
  const system = useColorScheme();
  const mode = usePrefsStore((s) => s.themeMode);
  const { accent } = useSchool();
  const theme = useMemo(() => buildTheme(mode, system, accent), [mode, system, accent]);
  return <ThemeContext.Provider value={theme}>{children}</ThemeContext.Provider>;
}

export const useTheme = (): Theme => useContext(ThemeContext);

/**
 * Pins the subtree to one scheme (same accent). Used so screens that still use the legacy light-only `palette`
 * keep rendering correctly in dark mode. See docs/THEME.md.
 */
export function ThemeScope({ force, children }: PropsWithChildren<{ force?: 'light' | 'dark' }>) {
  const parent = useTheme();
  const theme = useMemo(() => (force && force !== parent.scheme ? buildTheme(force, force, parent.colors.accent) : parent), [force, parent]);
  return <ThemeContext.Provider value={theme}>{children}</ThemeContext.Provider>;
}

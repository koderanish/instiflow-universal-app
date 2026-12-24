import { createContext, useContext, type PropsWithChildren } from 'react';

import { SCHOOL } from '@staff/config/school';

import { makeLightPalette, makeShadows, type Palette, type Shadows } from './palette';

export type Theme = {
  scheme: 'light';
  isDark: false;
  colors: Palette;
  shadow: Shadows;
};

/** Light only for now. The school's accent is compiled into the app. */
const theme: Theme = {
  scheme: 'light',
  isDark: false,
  colors: makeLightPalette(SCHOOL.accent),
  shadow: makeShadows(false),
};

const ThemeContext = createContext<Theme>(theme);

export function ThemeProvider({ children }: PropsWithChildren) {
  return <ThemeContext.Provider value={theme}>{children}</ThemeContext.Provider>;
}

export const useTheme = (): Theme => useContext(ThemeContext);

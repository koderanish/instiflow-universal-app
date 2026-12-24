export { darkPalette, lightPalette, makeDarkPalette, makeLightPalette, makeShadows, mix } from './palette';
export type { Palette, Shadows } from './palette';
export { buildTheme, resolveScheme, ThemeProvider, ThemeScope, useTheme } from './provider';
export type { Theme } from './provider';
export { useStyles, useThemed } from './use-styles';
export { THEMED_ROUTES, isThemedRoute, normalizeRouteName } from './themed-routes';
export { fonts } from './fonts';

// Legacy, light-only exports. Kept for screens that are not converted yet.
export { palette } from './colors';
export { shadows } from './shadows';
export { screenGradient } from './gradients';
export { spacing } from './spacing';
export { typography } from './typography';
export { radius } from './radius';
export { layout } from './layout';

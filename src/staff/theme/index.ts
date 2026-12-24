export { makeLightPalette, makeShadows, mix } from './palette';
export type { Palette, Shadows } from './palette';
export { ThemeProvider, useTheme } from './provider';
export type { Theme } from './provider';
export { useStyles, useThemed } from './use-styles';

export const fonts = {
  body: 'HankenGrotesk_400Regular',
  medium: 'HankenGrotesk_500Medium',
  semibold: 'HankenGrotesk_600SemiBold',
  bold: 'HankenGrotesk_700Bold',
  display: 'DMSerifDisplay_400Regular',
} as const;

export const radius = { chip: 20, card: 24, hero: 28, button: 28 } as const;

import type { TextStyle } from 'react-native';

/**
 * Text weights as style fragments: `{ ...fonts.semibold, fontSize: 17 }`.
 * The Parents app loads Hanken Grotesk and DM Serif Display with expo-google-fonts. Those packages are not in this app's
 * package.json yet, so these use the system font with the matching weight. Once they are installed, change
 * ONLY this file (return `{ fontFamily: 'HankenGrotesk_600SemiBold' }` etc.) and every screen follows.
 */
export const fonts = {
  body: { fontWeight: '400' },
  medium: { fontWeight: '500' },
  semibold: { fontWeight: '600' },
  bold: { fontWeight: '700' },
  display: { fontWeight: '700' },
} as const satisfies Record<string, TextStyle>;

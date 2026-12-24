import { Platform } from 'react-native';

/** System font stack; custom brand typography can be layered in later via expo-font. */
export const typography = {
  fontSizes: {
    xs: 11,
    sm: 13,
    md: 15,
    lg: 17,
    xl: 20,
    xxl: 24,
    display: 28,
  } as const,

  lineHeights: {
    tight: 1.2,
    normal: 1.4,
    relaxed: 1.6,
  } as const,

  fontWeights: {
    regular: '400',
    medium: '500',
    semiBold: '600',
    bold: '700',
  } as const,

  platformFontFamily: Platform.select({
    ios: 'System',
    android: 'Roboto',
    default: 'System',
  }),
} as const;

import { Platform } from 'react-native';

/**
 * @deprecated LEGACY light-only shadows. New code: `useTheme().shadow.card` (dark-mode aware).
 */
export const shadows = {
  card: Platform.select({
    ios: {
      shadowColor: '#1F1B18',
      shadowOpacity: 0.05,
      shadowRadius: 12,
      shadowOffset: { width: 0, height: 4 },
    },
    android: { elevation: 2 },
    default: {},
  }),
  pill: Platform.select({
    ios: {
      shadowColor: '#FF4F2E',
      shadowOpacity: 0.3,
      shadowRadius: 8,
      shadowOffset: { width: 0, height: 3 },
    },
    android: { elevation: 4 },
    default: {},
  }),
  dropdown: Platform.select({
    ios: {
      shadowColor: '#1F1B18',
      shadowOpacity: 0.1,
      shadowRadius: 16,
      shadowOffset: { width: 0, height: 8 },
    },
    android: { elevation: 10 },
    default: {},
  }),
  floating: Platform.select({
    ios: {
      shadowColor: '#1F1B18',
      shadowOpacity: 0.08,
      shadowRadius: 12,
      shadowOffset: { width: 0, height: 6 },
    },
    android: { elevation: 5 },
    default: {},
  }),
} as const;

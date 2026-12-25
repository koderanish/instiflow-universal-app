// Global test setup: deterministic environment before any module import.
process.env.EXPO_PUBLIC_API_URL = process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:3000';
process.env.EXPO_PUBLIC_APP_ENV = process.env.EXPO_PUBLIC_APP_ENV ?? 'development';

// SecureStore touches native code that does not exist in the Jest environment.
jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(async () => null),
  setItemAsync: jest.fn(async () => undefined),
  deleteItemAsync: jest.fn(async () => undefined),
  WHEN_UNLOCKED_THIS_DEVICE_ONLY: 1,
}));

// NetInfo uses native event emitters unavailable in Jest.
jest.mock('@react-native-community/netinfo', () => ({
  __esModule: true,
  default: {
    addEventListener: jest.fn(() => jest.fn()),
    fetch: jest.fn(async () => ({ isConnected: true, isInternetReachable: true })),
  },
  addEventListener: jest.fn(() => jest.fn()),
  fetch: jest.fn(async () => ({ isConnected: true, isInternetReachable: true })),
  useNetInfo: jest.fn(() => ({ isConnected: true, isInternetReachable: true })),
}));

// Safe-area hooks throw without a native provider; tests have no notch.
jest.mock('react-native-safe-area-context', () => {
  const { View } = jest.requireActual('react-native');
  const insets = { top: 0, right: 0, bottom: 0, left: 0 };
  return {
    SafeAreaProvider: ({ children }: { children?: unknown }) => children,
    SafeAreaView: View,
    useSafeAreaInsets: () => insets,
    initialWindowMetrics: null,
  };
});

// Reanimated 4 loads react-native-worklets native bindings at import time,
// which do not exist under Jest — importing the real module (or its shipped
// mock, which re-imports it) crashes the suite. This inline mock keeps
// animations inert and covers only the API surface this app uses.
jest.mock('react-native-reanimated', () => {
  const { View, Text, Image, ScrollView } = jest.requireActual('react-native');

  const identity = (value: unknown) => value;

  // Entering/exiting/layout presets are fluent builders (FadeInDown.delay(1).duration(2)...).
  // Any property access or call on this proxy just returns the proxy again.
  const builder: unknown = new Proxy(() => undefined, {
    get: () => builder,
    apply: () => builder,
    construct: () => builder as object,
  });

  const sharedValue = (initial: unknown) => {
    const box = {
      value: initial,
      get: () => box.value,
      set: (next: unknown) => {
        box.value = next;
      },
    };
    return box;
  };

  return {
    __esModule: true,
    default: {
      View,
      Text,
      Image,
      ScrollView,
      createAnimatedComponent: (component: unknown) => component,
    },
    View,
    Text,
    Image,
    ScrollView,
    createAnimatedComponent: (component: unknown) => component,
    useSharedValue: sharedValue,
    useAnimatedStyle: () => ({}),
    useAnimatedScrollHandler: () => undefined,
    useDerivedValue: (fn: () => unknown) => ({ value: fn() }),
    useReducedMotion: () => false,
    withTiming: identity,
    withSpring: identity,
    withDelay: identity,
    withRepeat: identity,
    withSequence: identity,
    cancelAnimation: () => undefined,
    interpolate: () => 0,
    Extrapolation: { CLAMP: 'clamp', EXTEND: 'extend', IDENTITY: 'identity' },
    ReduceMotion: { System: 'system', Always: 'always', Never: 'never' },
    FadeIn: builder,
    FadeInUp: builder,
    FadeInDown: builder,
    FadeOut: builder,
    FadeOutUp: builder,
    FadeOutDown: builder,
    LinearTransition: builder,
    Keyframe: builder,
    runOnJS: (fn: unknown) => fn,
    Easing: {
      linear: identity,
      ease: identity,
      quad: identity,
      cubic: identity,
      bezier: () => identity,
      inOut: identity,
      out: identity,
      in: identity,
    },
  };
});

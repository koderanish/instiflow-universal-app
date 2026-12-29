import { existsSync } from 'node:fs';
import { join } from 'node:path';

import type { ConfigContext, ExpoConfig } from 'expo/config';

import school from './school.config.json';

type AppEnv = 'development' | 'staging' | 'production';

/** EAS build profiles set EXPO_PUBLIC_APP_ENV (and APP_ENV) — see eas.json. */
function resolveAppEnv(raw: string | undefined): AppEnv {
  switch (raw) {
    case 'production':
      return 'production';
    case 'staging':
    case 'preview':
      return 'staging';
    default:
      return 'development';
  }
}

const APP_ENV = resolveAppEnv(process.env.EXPO_PUBLIC_APP_ENV ?? process.env.APP_ENV);

/** Non-production builds get their own id, scheme and name so they install side by side. */
const VARIANTS: Record<AppEnv, { idSuffix: string; schemeSuffix: string; nameSuffix: string }> = {
  development: { idSuffix: '.dev', schemeSuffix: 'dev', nameSuffix: ' (Dev)' },
  staging: { idSuffix: '.preview', schemeSuffix: 'preview', nameSuffix: ' (Preview)' },
  production: { idSuffix: '', schemeSuffix: '', nameSuffix: '' },
};

const variant = VARIANTS[APP_ENV];
const bundleIdentifier = `${school.bundleId}${variant.idSuffix}`;

/**
 * Google Maps key for the live bus map on Android builds. Optional: without it the app still builds and
 * the map screen shows its text-only fallback on Android. Expo Go and iOS (Apple Maps) need no key.
 */
const GOOGLE_MAPS_API_KEY = process.env.GOOGLE_MAPS_API_KEY?.trim() || undefined;

// Populated from `eas init` (@anishkumar101/instiflow-greenfield); env vars can still override.
const projectId = process.env.EAS_PROJECT_ID?.trim() || '39ce206b-92dd-494e-b08d-762e5215c002';
const owner = process.env.EAS_OWNER?.trim() || 'anishkumar101';

/**
 * Push credentials files (see docs/PUSH_SETUP.md). These are public client config, not secrets.
 * Picked up automatically once present in the repo root, or via EAS file env vars
 * (GOOGLE_SERVICES_JSON / GOOGLE_SERVICE_INFO_PLIST). Absent = app still builds, inbox-only.
 */
const googleServicesFile =
  process.env.GOOGLE_SERVICES_JSON?.trim() ||
  (existsSync(join(__dirname, 'google-services.json')) ? './google-services.json' : undefined);
const googleServiceInfoPlist =
  process.env.GOOGLE_SERVICE_INFO_PLIST?.trim() ||
  (existsSync(join(__dirname, 'GoogleService-Info.plist')) ? './GoogleService-Info.plist' : undefined);

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name: `InstiFlow${variant.nameSuffix}`,
  slug: school.slug,
  version: '1.0.0',
  orientation: 'portrait',
  icon: './assets/images/icon.png',
  scheme: `instiflow${variant.schemeSuffix}`,
  userInterfaceStyle: 'automatic',
  ...(owner ? { owner } : {}),
  ...(projectId
    ? {
        runtimeVersion: { policy: 'appVersion' as const },
        updates: {
          url: `https://u.expo.dev/${projectId}`,
          enabled: true,
          checkAutomatically: 'ON_LOAD' as const,
          fallbackToCacheTimeout: 0,
        },
      }
    : {}),
  ios: {
    bundleIdentifier,
    supportsTablet: false,
    ...(googleServiceInfoPlist ? { googleServicesFile: googleServiceInfoPlist } : {}),
    infoPlist: {
      NSCameraUsageDescription: 'Scan the Principal attendance QR code to mark attendance.',
      NSLocationWhenInUseUsageDescription:
        'Share your location when you scan attendance, and share the bus location with parents while a trip is running.',
      NSLocationAlwaysAndWhenInUseUsageDescription:
        'Keep sharing the bus location with parents when the screen is off during a trip.',
      UIBackgroundModes: ['location'],
    },
  },
  android: {
    package: bundleIdentifier,
    ...(googleServicesFile ? { googleServicesFile } : {}),
    adaptiveIcon: {
      backgroundColor: school.accent,
      foregroundImage: './assets/images/android-icon-foreground.png',
      backgroundImage: './assets/images/android-icon-background.png',
      monochromeImage: './assets/images/android-icon-monochrome.png',
    },
    predictiveBackGestureEnabled: false,
    permissions: [
      'CAMERA',
      'ACCESS_COARSE_LOCATION',
      'ACCESS_FINE_LOCATION',
      'ACCESS_BACKGROUND_LOCATION',
      'FOREGROUND_SERVICE',
      'FOREGROUND_SERVICE_LOCATION',
      'POST_NOTIFICATIONS',
    ],
    ...(GOOGLE_MAPS_API_KEY ? { config: { googleMaps: { apiKey: GOOGLE_MAPS_API_KEY } } } : {}),
  },
  web: {
    output: 'single',
    favicon: './assets/images/favicon.png',
  },
  plugins: [
    'expo-router',
    'expo-secure-store',
    ['expo-camera', { cameraPermission: 'Scan the Principal attendance QR code to mark attendance.' }],
    [
      'expo-location',
      {
        locationAlwaysAndWhenInUsePermission:
          'Keep sharing the bus location with parents when the screen is off during a trip.',
        isAndroidBackgroundLocationEnabled: true,
        isAndroidForegroundServiceEnabled: true,
      },
    ],
    [
      'expo-notifications',
      {
        icon: './assets/images/android-icon-monochrome.png',
        color: school.accent,
        defaultChannel: 'default',
      },
    ],
    [
      'expo-splash-screen',
      {
        backgroundColor: '#FAF7F4',
        image: './assets/images/splash-icon.png',
        imageWidth: 140,
      },
    ],
  ],
  experiments: {
    typedRoutes: true,
  },
  extra: {
    appEnv: APP_ENV,
    googleMapsConfigured: GOOGLE_MAPS_API_KEY !== undefined,
    ...(projectId ? { eas: { projectId } } : {}),
  },
});

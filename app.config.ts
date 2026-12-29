import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

import type { ConfigContext, ExpoConfig } from 'expo/config';

// app.config.ts runs in Node; @types/node is not a project dependency.
declare const __dirname: string;

/**
 * White-label Expo config — everything school-specific comes from
 * `schools/<id>.config.json` (see docs/WHITE_LABEL.md).
 *
 * The school is picked by `SCHOOL_ID` (EAS profiles) or
 * `EXPO_PUBLIC_SCHOOL_ID` (OTA scripts / local runs); the default is
 * Delhi Model. An unknown id fails the config load on purpose: shipping
 * the wrong school's name, bundle id or school code is worse than a
 * failed build.
 */

type SchoolConfig = {
  id: string;
  name: string;
  shortName: string;
  schoolCode: string;
  accent: string;
  appName: string;
  slug: string;
  bundleId: string;
  scheme: string;
  splashBackgroundColor: string;
  adaptiveIconBackgroundColor: string;
  easOwner: string;
  easProjectId: string | null;
  assets: {
    icon: string;
    adaptiveForeground: string;
    adaptiveBackground: string;
    adaptiveMonochrome: string;
    notificationIcon: string;
    splash: string;
    favicon: string;
  };
  firebase: {
    androidGoogleServicesFile: string;
    iosGoogleServicesFile: string;
  };
};

const DEFAULT_SCHOOL_ID = 'delhi-model';

function loadSchool(): SchoolConfig {
  const schoolsDir = join(__dirname, 'schools');
  const known = readdirSync(schoolsDir)
    .filter((file: string) => file.endsWith('.config.json'))
    .map((file: string) => file.replace(/\.config\.json$/, ''));
  const id =
    process.env.SCHOOL_ID?.trim() || process.env.EXPO_PUBLIC_SCHOOL_ID?.trim() || DEFAULT_SCHOOL_ID;
  if (!/^[a-z0-9][a-z0-9-]*$/.test(id) || !known.includes(id)) {
    throw new Error(
      `Unknown SCHOOL_ID "${id}". Known schools: ${known.join(', ')}. ` +
        'Fix SCHOOL_ID / EXPO_PUBLIC_SCHOOL_ID, or add the school first (docs/WHITE_LABEL.md).',
    );
  }
  return JSON.parse(readFileSync(join(schoolsDir, `${id}.config.json`), 'utf8')) as SchoolConfig;
}

const school = loadSchool();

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

/**
 * One EAS project per school (own slug, own OTA channels, own credentials).
 * `EAS_PROJECT_ID` overrides the config value; a school without a project
 * yet (easProjectId: null) still loads locally and for `expo config`, but
 * EAS build / OTA need the project created first — see docs/WHITE_LABEL.md.
 */
const projectId = process.env.EAS_PROJECT_ID?.trim() || school.easProjectId || undefined;
const owner = process.env.EAS_OWNER?.trim() || school.easOwner || undefined;
if (!projectId) {
  console.warn(
    `[white-label] ${school.name} (${school.id}) has no EAS project id yet. ` +
      'Local runs work; create the EAS project and set easProjectId in ' +
      `schools/${school.id}.config.json (or EAS_PROJECT_ID) before EAS build / OTA.`,
  );
}

/**
 * Generated icon/splash PNGs are binary and are produced locally by
 * `python3 scripts/generate-school-assets.py <school-id>`. Until that has
 * run on this machine, fall back to the shared InstiFlow artwork so
 * `expo config` / OTA export never breaks; a native build made after
 * generating the assets picks the school artwork up automatically.
 */
const FALLBACK_ASSETS: SchoolConfig['assets'] = {
  icon: './assets/images/icon.png',
  adaptiveForeground: './assets/images/android-icon-foreground.png',
  adaptiveBackground: './assets/images/android-icon-background.png',
  adaptiveMonochrome: './assets/images/android-icon-monochrome.png',
  notificationIcon: './assets/images/android-icon-monochrome.png',
  splash: './assets/images/splash-icon.png',
  favicon: './assets/images/favicon.png',
};

let warnedMissingAssets = false;

function assetPath(key: keyof SchoolConfig['assets']): string {
  const wanted = school.assets[key];
  if (existsSync(join(__dirname, wanted))) return wanted;
  if (!warnedMissingAssets) {
    warnedMissingAssets = true;
    console.warn(
      `[white-label] Generated artwork for ${school.id} is missing on this machine ` +
        `(first missing: ${wanted}); using the shared InstiFlow artwork for now. ` +
        `Run: python3 scripts/generate-school-assets.py ${school.id}`,
    );
  }
  return FALLBACK_ASSETS[key];
}

/**
 * Push credentials files (see docs/PUSH_SETUP.md). These are public client config, not secrets.
 * Per school: `schools/<id>/google-services.json` + `GoogleService-Info.plist`
 * (paths in the school config), or EAS file env vars
 * (GOOGLE_SERVICES_JSON / GOOGLE_SERVICE_INFO_PLIST). Absent = app still builds, inbox-only.
 */
function firebaseFile(envValue: string | undefined, configPath: string): string | undefined {
  const fromEnv = envValue?.trim();
  if (fromEnv) return fromEnv;
  return existsSync(join(__dirname, configPath)) ? configPath : undefined;
}

const googleServicesFile = firebaseFile(
  process.env.GOOGLE_SERVICES_JSON,
  school.firebase.androidGoogleServicesFile,
);
const googleServiceInfoPlist = firebaseFile(
  process.env.GOOGLE_SERVICE_INFO_PLIST,
  school.firebase.iosGoogleServicesFile,
);

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name: `${school.appName}${variant.nameSuffix}`,
  slug: school.slug,
  version: '1.0.0',
  orientation: 'portrait',
  icon: assetPath('icon'),
  scheme: `${school.scheme}${variant.schemeSuffix}`,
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
      backgroundColor: school.adaptiveIconBackgroundColor,
      foregroundImage: assetPath('adaptiveForeground'),
      backgroundImage: assetPath('adaptiveBackground'),
      monochromeImage: assetPath('adaptiveMonochrome'),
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
    favicon: assetPath('favicon'),
  },
  plugins: [
    'expo-router',
    'expo-secure-store',
    [
      'expo-camera',
      { cameraPermission: 'Scan the Principal attendance QR code to mark attendance.' },
    ],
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
        icon: assetPath('notificationIcon'),
        color: school.accent,
        defaultChannel: 'default',
      },
    ],
    [
      'expo-splash-screen',
      {
        backgroundColor: school.splashBackgroundColor,
        image: assetPath('splash'),
        imageWidth: 140,
      },
    ],
  ],
  experiments: {
    typedRoutes: true,
  },
  extra: {
    appEnv: APP_ENV,
    schoolId: school.id,
    schoolCode: school.schoolCode,
    schoolName: school.name,
    googleMapsConfigured: GOOGLE_MAPS_API_KEY !== undefined,
    ...(projectId ? { eas: { projectId } } : {}),
  },
});

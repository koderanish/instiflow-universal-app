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

/**
 * EAS build profiles set EXPO_PUBLIC_APP_ENV (and APP_ENV) — see eas.json:
 * development -> development, *-preview -> staging, *-production and
 * *-internal -> production (the internal APK is a production build).
 * First non-empty value wins, so an empty EXPO_PUBLIC_APP_ENV injected by
 * an EAS environment cannot silently downgrade a production build to dev.
 */
function resolveAppEnv(raw: string | undefined): AppEnv | null {
  switch (raw?.trim().toLowerCase()) {
    case 'production':
    case 'prod':
      return 'production';
    case 'staging':
    case 'preview':
      return 'staging';
    case 'development':
    case 'dev':
      return 'development';
    default:
      return null;
  }
}

/**
 * True only while EAS Build itself is evaluating this config for a native
 * build (EAS sets EAS_BUILD / EAS_BUILD_PROFILE / EAS_BUILD_PLATFORM on the
 * builder, including `eas build --local`). `expo config`, `expo start` and
 * OTA (`eas update`) do not set them, so a missing Firebase file can fail a
 * production *build* without ever blocking an OTA publish.
 */
const IS_EAS_BUILD =
  process.env.EAS_BUILD?.trim().toLowerCase() === 'true' ||
  Boolean(process.env.EAS_BUILD_PROFILE?.trim());
const EAS_BUILD_PROFILE = process.env.EAS_BUILD_PROFILE?.trim().toLowerCase() ?? '';
const EAS_BUILD_PLATFORM = process.env.EAS_BUILD_PLATFORM?.trim().toLowerCase() ?? '';

/** Last-resort env from the profile name, if a profile forgets its env block. */
function appEnvFromProfile(profile: string): AppEnv | null {
  if (profile.endsWith('production') || profile.endsWith('internal')) return 'production';
  if (profile.endsWith('preview') || profile.endsWith('staging')) return 'staging';
  if (profile.endsWith('development') || profile.endsWith('dev')) return 'development';
  return null;
}

const APP_ENV: AppEnv =
  resolveAppEnv(process.env.EXPO_PUBLIC_APP_ENV) ??
  resolveAppEnv(process.env.APP_ENV) ??
  appEnvFromProfile(EAS_BUILD_PROFILE) ??
  'development';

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
 * (GOOGLE_SERVICES_JSON / GOOGLE_SERVICE_INFO_PLIST).
 *
 * A missing file used to be silent: the build succeeded inbox-only and push
 * never worked, with nothing in the build log saying why. Now:
 * - production EAS native build: FAIL, naming the exact missing path, so a
 *   push-less production/internal APK can never ship by accident. Only the
 *   file for the platform being built is required (an Android build does
 *   not need the iOS plist, and vice versa).
 * - development/preview builds, local runs and OTA: loud warning, config
 *   still loads (inbox-only until the file is added).
 * - a present file with no client for this build's package (variant suffix
 *   included): production EAS build fails; preview/dev warns and omits the
 *   file so the variant is knowingly inbox-only, never silently broken.
 */
function firebaseFile(
  envName: string,
  envValue: string | undefined,
  configPath: string,
  platform: 'android' | 'ios',
): string | undefined {
  const fromEnv = envValue?.trim();
  const wanted = fromEnv || configPath;
  // EAS file env vars arrive as an absolute path on the builder; the school
  // config path is relative to the project root.
  const onDisk = fromEnv ? wanted : join(__dirname, configPath);
  if (existsSync(onDisk)) {
    if (platform !== 'android') return wanted;
    // The file must contain a client for THIS build's package, variant
    // suffix included (com.instiflow.dmps.preview / .dev). A production-only
    // google-services.json included in a preview/dev build used to break
    // push silently: build green, token fetch failing on the phone.
    const check = checkGoogleServicesPackage(onDisk);
    if (check.ok) return wanted;
    const message =
      `[white-label] ${wanted} for ${school.name} (${school.id}) ` +
      (check.invalid
        ? 'is not valid JSON. Download google-services.json again from Firebase console (docs/PUSH_SETUP.md).'
        : `has no Android client for package ${bundleIdentifier} ` +
          `(found: ${check.packages.join(', ') || 'none'}). ` +
          `Register ${bundleIdentifier} as an Android app in the Firebase project, ` +
          'download the updated google-services.json (one file covers every ' +
          'package), and replace this file. See docs/PUSH_SETUP.md.');
    if (APP_ENV === 'production') {
      // Fail the native build; only warn on config/OTA loads so publishing a
      // JS update is never blocked by a native file problem.
      if (IS_EAS_BUILD) throw new Error(message);
      console.warn(`${message} A production EAS android build will FAIL until this is fixed.`);
      return wanted;
    }
    // Preview/dev variant mismatch: warn loudly and OMIT the file, so the
    // build is knowingly inbox-only instead of silently push-broken. Push
    // testing on this variant needs the variant package registered above;
    // otherwise test push on a production/internal build.
    console.warn(
      `${message} Continuing WITHOUT google-services.json for this ${APP_ENV} ` +
        `build (package ${bundleIdentifier}): push will NOT work in this variant.`,
    );
    return undefined;
  }
  const buildingThisPlatform =
    !EAS_BUILD_PLATFORM || EAS_BUILD_PLATFORM === platform || EAS_BUILD_PLATFORM === 'all';
  const message =
    `[white-label] Firebase ${platform} file is MISSING for ${school.name} (${school.id}): ` +
    `${wanted} does not exist${fromEnv ? ` (${envName} points at it)` : ''}. ` +
    'Without it this build has NO push notifications (inbox-only). ' +
    `Add the file from Firebase console at ${configPath} and commit it, ` +
    `or set the ${envName} EAS file environment variable. See docs/PUSH_SETUP.md.`;
  if (APP_ENV === 'production' && IS_EAS_BUILD && buildingThisPlatform) {
    throw new Error(
      `${message} Refusing to make a production ${platform} build without push setup ` +
        `(profile: ${EAS_BUILD_PROFILE || 'unknown'}).`,
    );
  }
  console.warn(
    APP_ENV === 'production'
      ? `${message} A production EAS ${platform} build will FAIL until this is fixed.`
      : `${message} Continuing without push for this ${APP_ENV} run.`,
  );
  return undefined;
}

/**
 * A present-but-wrong google-services.json (another school's file, or one
 * registered only for the production package while this is a .preview/.dev
 * variant) breaks push just as silently as a missing one, so every config
 * load checks that some client in the file is registered for this build's
 * package id (bundleIdentifier, variant suffix included).
 */
function checkGoogleServicesPackage(onDisk: string): {
  ok: boolean;
  invalid: boolean;
  packages: string[];
} {
  try {
    const parsed = JSON.parse(readFileSync(onDisk, 'utf8')) as {
      client?: { client_info?: { android_client_info?: { package_name?: string } } }[];
    };
    const packages = (parsed.client ?? [])
      .map((client) => client.client_info?.android_client_info?.package_name)
      .filter((name): name is string => Boolean(name));
    return { ok: packages.includes(bundleIdentifier), invalid: false, packages };
  } catch {
    return { ok: false, invalid: true, packages: [] };
  }
}

const googleServicesFile = firebaseFile(
  'GOOGLE_SERVICES_JSON',
  process.env.GOOGLE_SERVICES_JSON,
  school.firebase.androidGoogleServicesFile,
  'android',
);
const googleServiceInfoPlist = firebaseFile(
  'GOOGLE_SERVICE_INFO_PLIST',
  process.env.GOOGLE_SERVICE_INFO_PLIST,
  school.firebase.iosGoogleServicesFile,
  'ios',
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
    schoolAccent: school.accent,
    googleMapsConfigured: GOOGLE_MAPS_API_KEY !== undefined,
    androidPackage: bundleIdentifier,
    pushChannel: 'default',
    ...(projectId ? { eas: { projectId } } : {}),
  },
});

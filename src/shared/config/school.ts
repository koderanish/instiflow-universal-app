import delhiModel from '../../../schools/delhi-model.config.json';
import greenfield from '../../../schools/greenfield.config.json';

/**
 * White-label school registry — one build per school.
 *
 * The school is chosen at bundle/build time, never by the user:
 * `EXPO_PUBLIC_SCHOOL_ID` (set by the EAS profile / OTA script, see
 * eas.json and docs/WHITE_LABEL.md) picks the entry, and the default is
 * Delhi Model. An unknown id fails loudly instead of silently shipping
 * another school's name, logo and school code.
 *
 * Adding a school: run `node scripts/add-school.mjs …`, then register the
 * new config here with a static import (Metro cannot bundle a dynamic
 * require, so every school must be listed explicitly).
 */

export type SchoolConfig = {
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
  logoBase64File: string | null;
  logoDataUri: string | null;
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

export const SCHOOLS: Record<string, SchoolConfig> = {
  'delhi-model': delhiModel as SchoolConfig,
  greenfield: greenfield as SchoolConfig,
};

export const DEFAULT_SCHOOL_ID = 'delhi-model';

export function resolveSchoolId(raw: string | undefined | null): string {
  const id = raw?.trim() || DEFAULT_SCHOOL_ID;
  if (!SCHOOLS[id]) {
    throw new Error(
      `Unknown SCHOOL_ID "${id}". Known schools: ${Object.keys(SCHOOLS).join(', ')}. ` +
        'Fix EXPO_PUBLIC_SCHOOL_ID / SCHOOL_ID, or add the school first (docs/WHITE_LABEL.md).',
    );
  }
  return id;
}

const selected = SCHOOLS[resolveSchoolId(process.env.EXPO_PUBLIC_SCHOOL_ID)] as SchoolConfig;

/** School identity compiled into this build. */
export const SCHOOL = {
  id: selected.id,
  name: selected.name,
  shortName: selected.shortName,
  /** Backend school_code sent with every login — never typed by the user. */
  code: selected.schoolCode,
  accent: selected.accent,
  appName: selected.appName,
  slug: selected.slug,
  bundleId: selected.bundleId,
  scheme: selected.scheme,
  /** Bundled crest (data URI) shown before sign-in; null = initials tile. */
  logoDataUri: selected.logoDataUri,
} as const;

/** Branding rules: no React, no storage, no network. */

import { SCHOOL } from '@shared/config/school';

/** What the school looks like in the app. */
export type Branding = {
  name: string;
  /** One to three letters shown on the logo tile when there is no logo image. */
  shortName: string;
  /** An https URL or a small PNG/JPEG/WEBP data URL. Null means "show the initials". */
  logoUrl: string | null;
  accent: string;
};

/** The accent used until a school supplies its own. */
export const DEFAULT_ACCENT = '#FF4F2E';

/** Pre-login branding is this build's school: name, crest and accent. */
export const DEFAULT_BRANDING: Branding = {
  name: SCHOOL.name,
  shortName: SCHOOL.shortName,
  logoUrl: SCHOOL.logoDataUri,
  accent: SCHOOL.accent,
};

const HEX = /^#[0-9a-fA-F]{6}$/;
const IMAGE_DATA_URL = /^data:image\/(png|jpe?g|webp);base64,[A-Za-z0-9+/=]+$/;
const MAX_LOGO_DATA_URL_LENGTH = 256 * 1024;

export const isHexColour = (value: unknown): value is string =>
  typeof value === 'string' && HEX.test(value);

export const isUsableLogo = (value: unknown): value is string => {
  if (typeof value !== 'string' || value.length === 0) return false;
  if (value.startsWith('https://')) {
    try {
      const parsed = new URL(value);
      return parsed.protocol === 'https:' && parsed.hostname.length > 0;
    } catch {
      return false;
    }
  }
  return value.length <= MAX_LOGO_DATA_URL_LENGTH && IMAGE_DATA_URL.test(value);
};

const text = (value: unknown, fallback: string): string =>
  typeof value === 'string' && value.trim() ? value.trim() : fallback;

/** "Green Valley School" gives "GV"; "Gis" gives "GI". */
export function initialsOf(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  const [first, second] = words;
  if (!first) return DEFAULT_BRANDING.shortName;
  if (!second) return first.slice(0, 2).toUpperCase();
  return `${first.charAt(0)}${second.charAt(0)}`.toUpperCase();
}

/** The part of the signed-in teacher's institution that branding needs. */
export type InstitutionBrand = { name?: unknown; logo_url?: unknown; brand_color?: unknown };

/**
 * Builds branding from the institution the backend returns with the signed-in user (`user.institution`).
 * Anything missing or odd falls back to the defaults. `brand_color` is read if the backend ever sends one;
 * today it does not, so the accent stays the default.
 */
export function fromInstitution(
  institution: InstitutionBrand | null | undefined,
  fallback: Branding = DEFAULT_BRANDING,
): Branding {
  if (!institution) return fallback;
  const name = text(institution.name, fallback.name);
  return {
    name,
    shortName: name === fallback.name ? fallback.shortName : initialsOf(name),
    logoUrl: isUsableLogo(institution.logo_url)
      ? institution.logo_url
      : name === fallback.name
        ? fallback.logoUrl
        : null,
    accent: isHexColour(institution.brand_color)
      ? institution.brand_color.toUpperCase()
      : fallback.accent,
  };
}

/** Relative luminance, 0 (black) to 1 (white). */
export function luminance(hex: string): number {
  const channel = (shift: number) => {
    const v = parseInt(hex.slice(shift, shift + 2), 16) / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5);
}

const contrast = (a: number, b: number) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);

/** Dark ink or white, whichever reads better on the given colour. */
export function onColour(hex: string, ink = '#1F1B18'): string {
  const l = luminance(hex);
  return contrast(l, luminance(ink)) >= contrast(l, 1) ? ink : '#FFFFFF';
}

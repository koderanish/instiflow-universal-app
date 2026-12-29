/**
 * Signing-out branding snapshot. Pure: no React, no storage, no network.
 *
 * The overlay must keep showing the school after the session (and with it
 * `user.institution`) is cleared, so logout snapshots the brand first and
 * the overlay renders from the snapshot, never from the live user.
 */
import { SCHOOL } from '../config/school';

export interface SigningOutBrand {
  /** School name; the compiled school when the account has no institution. */
  name: string;
  /** Letters for the logo tile when there is no usable logo image. */
  initials: string;
  /** School logo (https or small image data URL), null for initials. */
  logoUrl: string | null;
}

export const FALLBACK_SIGNING_OUT_BRAND: SigningOutBrand = {
  name: SCHOOL.name,
  initials: SCHOOL.shortName.slice(0, 2).toUpperCase(),
  logoUrl: SCHOOL.logoDataUri,
};

/** Keep the overlay up at least this long so it never flashes. */
export const SIGNING_OUT_MIN_MS = 900;
/** Brief hold after the session clears, covering the move to login. */
export const SIGNING_OUT_HOLD_MS = 350;

const IMAGE_DATA_URL = /^data:image\/(png|jpe?g|webp);base64,[A-Za-z0-9+/=]+$/;
const MAX_LOGO_DATA_URL_LENGTH = 256 * 1024;

export function isUsableLogoUrl(value: unknown): value is string {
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
}

/** "Green Valley School" gives "GV"; "Greenfield" gives "GR". */
export function brandInitials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  const [first, second] = words;
  if (!first) return FALLBACK_SIGNING_OUT_BRAND.initials;
  if (!second) return first.slice(0, 2).toUpperCase();
  return `${first.charAt(0)}${second.charAt(0)}`.toUpperCase();
}

type BrandSource =
  | {
      institution?: { name?: unknown; logo_url?: unknown } | null;
    }
  | null
  | undefined;

/** Snapshot the school brand from the signed-in user, before it is cleared. */
export function signingOutBrandFor(user: BrandSource): SigningOutBrand {
  const institution = user?.institution;
  const rawName = institution?.name;
  const name =
    typeof rawName === 'string' && rawName.trim()
      ? rawName.trim()
      : FALLBACK_SIGNING_OUT_BRAND.name;
  const logo = institution?.logo_url;
  return {
    name,
    initials:
      name === FALLBACK_SIGNING_OUT_BRAND.name
        ? FALLBACK_SIGNING_OUT_BRAND.initials
        : brandInitials(name),
    // No institution logo: show the compiled school crest, not initials.
    logoUrl: isUsableLogoUrl(logo)
      ? logo
      : name === FALLBACK_SIGNING_OUT_BRAND.name
        ? FALLBACK_SIGNING_OUT_BRAND.logoUrl
        : null,
  };
}

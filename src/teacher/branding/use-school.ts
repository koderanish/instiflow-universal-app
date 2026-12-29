import { useEffect, useMemo } from 'react';
import { AppState, Platform } from 'react-native';

import { useBrandingStore } from '@parent/branding/store';
import { SCHOOL } from '@shared/config/school';
import { useAuthStore } from '@teacher/stores/auth-store';

import { fromInstitution, type Branding } from './rules';

/**
 * White-label build: before sign-in the branding is the compiled school
 * (name + bundled crest), so the login screen is the school's own. The
 * public branding endpoint then supplies the admin's current logo/colour,
 * and returning to the app refreshes it without a new build or OTA.
 */
const COMPILED_SCHOOL: Branding = {
  name: SCHOOL.name,
  shortName: SCHOOL.shortName,
  logoUrl: SCHOOL.logoDataUri,
  accent: SCHOOL.accent,
};

/** Name, initials, logo and accent for the signed-in member's school. */
export function useSchool(): Branding {
  const institution = useAuthStore((s) => s.user?.institution ?? null);
  const live = useBrandingStore((s) => s.branding);
  const hasLiveBranding = useBrandingStore((s) => s.hasLiveBranding);
  const restore = useBrandingStore((s) => s.restore);
  const refresh = useBrandingStore((s) => s.refresh);

  useEffect(() => {
    void restore().then(() => refresh(true));
    const sub = AppState.addEventListener('change', (next) => {
      if (next === 'active') void refresh(true);
    });
    return () => sub.remove();
  }, [restore, refresh]);

  const branding = useMemo<Branding>(() => {
    const fromLogin = fromInstitution(institution, COMPILED_SCHOOL);
    if (!hasLiveBranding) return fromLogin;
    return {
      name: live.name || fromLogin.name,
      shortName: live.shortName || fromLogin.shortName,
      logoUrl: live.logoUrl ?? fromLogin.logoUrl,
      accent: live.accent || fromLogin.accent,
    };
  }, [institution, live, hasLiveBranding]);

  useEffect(() => {
    if (Platform.OS === 'web' && typeof document !== 'undefined') {
      document.title = `${branding.name} · InstiFlow`;
    }
  }, [branding.name]);
  return branding;
}

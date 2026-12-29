import { useEffect, useMemo } from 'react';
import { Platform } from 'react-native';

import { SCHOOL } from '@shared/config/school';
import { useAuthStore } from '@teacher/stores/auth-store';

import { fromInstitution, type Branding } from './rules';

/**
 * White-label build: before sign-in the branding is the compiled school
 * (name + bundled crest), so the login screen is the school's own. After
 * sign-in the institution from the backend takes over, falling back to
 * the compiled school for anything it does not supply.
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
  const branding = useMemo(() => fromInstitution(institution, COMPILED_SCHOOL), [institution]);
  // Browser tab title is the school, before and after sign-in.
  useEffect(() => {
    if (Platform.OS === 'web' && typeof document !== 'undefined') {
      document.title = `${branding.name} · InstiFlow`;
    }
  }, [branding.name]);
  return branding;
}

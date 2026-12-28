import { useEffect, useMemo } from 'react';
import { Platform } from 'react-native';

import { SCHOOL } from '@shared/config/school';
import { useAuthStore } from '@teacher/stores/auth-store';

import { DEFAULT_BRANDING, fromInstitution, type Branding } from './rules';

/**
 * Before sign-in the branding is neutral InstiFlow: this is a multi-school
 * build, so no compiled-in school name may show for another school. The
 * accent still comes from the build config until a school supplies its own.
 */
const NEUTRAL_SCHOOL: Branding = { ...DEFAULT_BRANDING, accent: SCHOOL.accent };

/** Name, initials, logo and accent for the signed-in member's school. */
export function useSchool(): Branding {
  const institution = useAuthStore((s) => s.user?.institution ?? null);
  const branding = useMemo(() => fromInstitution(institution, NEUTRAL_SCHOOL), [institution]);
  // Browser tab title follows the signed-in school, never a compiled-in name.
  useEffect(() => {
    if (Platform.OS === 'web' && typeof document !== 'undefined') {
      document.title = branding.name === DEFAULT_BRANDING.name ? 'InstiFlow' : `${branding.name} · InstiFlow`;
    }
  }, [branding.name]);
  return branding;
}

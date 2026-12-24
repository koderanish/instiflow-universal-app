import { useMemo } from 'react';

import { SCHOOL } from '@shared/config/school';
import { useAuthStore } from '@teacher/stores/auth-store';

import { fromInstitution, type Branding } from './rules';

const COMPILED_SCHOOL: Branding = {
  name: SCHOOL.name,
  shortName: SCHOOL.shortName.slice(0, 3).toUpperCase(),
  logoUrl: null,
  accent: SCHOOL.accent,
};

/**
 * Name, initials, logo and accent for the signed-in member's school.
 * Before sign-in this is the school this build was compiled for.
 */
export function useSchool(): Branding {
  const institution = useAuthStore((s) => s.user?.institution ?? null);
  return useMemo(() => fromInstitution(institution, COMPILED_SCHOOL), [institution]);
}

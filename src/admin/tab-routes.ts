/** Names of the four Admin tabs in bar order. */
export const ADMIN_TAB_NAMES = ['index', 'students', 'finance', 'more'] as const;

export type AdminTabName = (typeof ADMIN_TAB_NAMES)[number];

/**
 * Which Admin tab owns `pathname` ('/admin', '/admin/students',
 * '/admin/(app)/(tabs)/finance' ...); null when no tab does.
 */
export function adminActiveTabName(pathname: string): AdminTabName | null {
  // Expo Router pathnames may keep group segments: '/admin/(app)/(tabs)/more'.
  // Strip '(...)' groups and the role prefix so the first real segment decides.
  const segments = pathname.split('/').filter((s) => Boolean(s) && !s.startsWith('('));
  if (segments[0] === 'admin') segments.shift();
  const segment = segments[0] ?? 'index';
  if (segment === 'index') return 'index';
  return (ADMIN_TAB_NAMES as readonly string[]).includes(segment)
    ? (segment as AdminTabName)
    : null;
}

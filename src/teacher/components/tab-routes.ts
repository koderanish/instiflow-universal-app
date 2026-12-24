/** Names of the four tabs in bar order. */
export const TAB_NAMES = ['index', 'diary', 'messages', 'profile'] as const;

/** Routes that stay reachable but have no tab of their own: the tab they belong to stays lit. */
const HIDDEN_ROUTE_OWNER: Record<string, (typeof TAB_NAMES)[number]> = {
  schedule: 'index',
  assignments: 'diary',
  students: 'diary',
  classes: 'index',
};

/** Role prefixes in the unified app's route paths (`/teacher/(app)/(tabs)/diary`). */
const ROLE_PREFIXES = new Set(['teacher', 'parent', 'staff']);

/** Index of the tab that owns `pathname` ('/', '/classes', '/schedule' ...); -1 when none does. */
export function activeTabIndex(pathname: string): number {
  // Expo Router pathnames keep group segments: '/teacher/(app)/(tabs)/schedule'.
  // Strip '(...)' groups and the role prefix so the first real segment decides the owner.
  const segments = pathname.split('/').filter((s) => Boolean(s) && !s.startsWith('('));
  if (segments[0] && ROLE_PREFIXES.has(segments[0])) segments.shift();
  const segment = segments[0] ?? 'index';
  const isRoot = pathname === '/' || pathname.endsWith('(tabs)') || segment === 'index';
  const name = isRoot ? 'index' : (HIDDEN_ROUTE_OWNER[segment] ?? segment);
  return TAB_NAMES.findIndex((tab) => tab === name);
}

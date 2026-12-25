/**
 * Routes whose screen code already uses the theme hooks (`useTheme` / `useStyles`) and therefore may follow dark mode.
 * Every other route still uses the legacy light-only `palette`, so it is pinned to light (see ScreenThemeBoundary).
 *
 * PHASE 2: when you convert a screen, add its route name here. Names are the file path under the navigator's
 * folder without the extension and without a trailing `/index`, e.g. `settings`, `classes/[id]`, `marks/enter`.
 * For the tab screens that is `index`, `diary`, `messages`, `profile` (plus the hidden `schedule`, `assignments`, `students`).
 */
export const THEMED_ROUTES: ReadonlySet<string> = new Set<string>([
  'settings',
  'index',
  'schedule',
  'messages',
  'messages/[id]',
  'profile',
  'notifications',
  'help',
  'diary',
  'classes/[id]',
  'students',
  'students/[id]',
  'attendance',
  'attendance/history',
  'assignments',
  'assignments/create',
  'assignments/details',
  'assignments/submissions',
  'communication',
  'class-log',
  'marks',
  'marks/enter',
  'exams',
  'exams/[id]',
  'results',
  'syllabus',
  'leave',
  'pay',
  'change-password',
  'self-attendance',
]);

/** `settings/index` and `settings` are the same route. */
export const normalizeRouteName = (name: string): string => name.replace(/\/index$/, '');

/** Route groups such as `(tabs)` only contain other routes, so they never pin the theme themselves. */
export const isThemedRoute = (name: string): boolean => name.startsWith('(') || THEMED_ROUTES.has(normalizeRouteName(name));

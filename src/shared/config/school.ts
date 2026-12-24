import school from '../../../school.config.json';

/** School identity compiled into this app. One build per school. */
export const SCHOOL = {
  name: school.name,
  shortName: school.shortName,
  code: school.schoolCode,
  accent: school.accent,
  slug: school.slug,
  bundleId: school.bundleId,
} as const;

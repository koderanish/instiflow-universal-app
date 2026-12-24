/** Choices saved on this phone only: appearance and language. Pure parsing, no storage. */

export const THEME_MODES = ['system', 'light', 'dark'] as const;
export type ThemeMode = (typeof THEME_MODES)[number];

export const LANGUAGES = ['en', 'hi'] as const;
export type Language = (typeof LANGUAGES)[number];

export type SavedPrefs = {
  /** Follows the phone unless the teacher picks light or dark. */
  themeMode: ThemeMode;
  /** Null follows the phone's language (Hindi if it is Hindi, otherwise English). */
  language: Language | null;
};

export const defaultPrefs = (): SavedPrefs => ({ themeMode: 'system', language: null });

export const isThemeMode = (value: unknown): value is ThemeMode => typeof value === 'string' && (THEME_MODES as readonly string[]).includes(value);
export const isLanguage = (value: unknown): value is Language => typeof value === 'string' && (LANGUAGES as readonly string[]).includes(value);

/** Reads what was saved. Unknown or damaged data falls back to the defaults, key by key. */
export const parsePrefs = (raw: string | null | undefined): SavedPrefs => {
  const base = defaultPrefs();
  if (!raw) return base;
  try {
    const data: unknown = JSON.parse(raw);
    if (typeof data !== 'object' || data === null) return base;
    const record = data as Record<string, unknown>;
    if (isThemeMode(record.themeMode)) base.themeMode = record.themeMode;
    if (isLanguage(record.language)) base.language = record.language;
    return base;
  } catch {
    return base;
  }
};

export const serializePrefs = (prefs: SavedPrefs): string => JSON.stringify(prefs);

import { defaultPrefs, parsePrefs, serializePrefs } from '../prefs';

describe('prefs', () => {
  it('starts on system appearance and the phone language', () => {
    expect(defaultPrefs()).toEqual({ themeMode: 'system', language: null });
  });

  it('round-trips a saved choice', () => {
    const saved = { themeMode: 'dark', language: 'hi' } as const;
    expect(parsePrefs(serializePrefs(saved))).toEqual(saved);
  });

  it('falls back key by key for unknown or damaged data', () => {
    expect(parsePrefs(null)).toEqual(defaultPrefs());
    expect(parsePrefs('{oops')).toEqual(defaultPrefs());
    expect(parsePrefs('42')).toEqual(defaultPrefs());
    expect(parsePrefs('{"themeMode":"neon","language":"hi"}')).toEqual({ themeMode: 'system', language: 'hi' });
    expect(parsePrefs('{"themeMode":"light","language":"fr"}')).toEqual({ themeMode: 'light', language: null });
  });
});

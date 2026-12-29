import { en } from '../en';
import { hi } from '../hi';
import { MONTHS, MONTHS_SHORT, WEEKDAYS, WEEKDAYS_SHORT } from '../names';
import { defaultT, makeT, pluralForm, translate } from '../translate';

describe('i18n', () => {
  it('Hindi has exactly the English keys and no empty strings', () => {
    expect(Object.keys(hi).sort()).toEqual(Object.keys(en).sort());
    for (const [key, value] of Object.entries(hi))
      expect(`${key}: ${value.trim() ? 'ok' : 'empty'}`).toBe(`${key}: ok`);
  });

  it('has no TODO/placeholder strings in either language', () => {
    for (const [lang, table] of [
      ['en', en],
      ['hi', hi],
    ] as const) {
      for (const [key, value] of Object.entries(table)) {
        expect(
          `${lang}.${key}: ${/\b(TODO|FIXME|TBD|lorem)\b/i.test(value) ? 'placeholder' : 'ok'}`,
        ).toBe(`${lang}.${key}: ok`);
      }
    }
  });

  it('translates Hindi rather than copying English (outside brand names and symbols)', () => {
    const devanagari = /[\u0900-\u097F]/;
    const untranslated = Object.keys(en).filter((key) => {
      const k = key as keyof typeof en;
      return (
        hi[k] === en[k] &&
        /[A-Za-z]{4,}/.test(en[k].replace(/\{\w+\}/g, '')) &&
        !devanagari.test(hi[k])
      );
    });
    // Brand/loanword strings may legitimately match; this guards against wholesale copy-paste.
    expect(untranslated.length).toBeLessThan(Object.keys(en).length * 0.1);
  });

  it('keeps the same placeholders in both languages', () => {
    const holes = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort().join(',');
    for (const key of Object.keys(en) as (keyof typeof en)[])
      expect(`${key}=${holes(hi[key])}`).toBe(`${key}=${holes(en[key])}`);
  });

  it('prefixes every key with a namespace and gives plurals both forms', () => {
    const keys = Object.keys(en);
    for (const key of keys)
      expect(`${key}: ${/^[a-z]+\./.test(key) ? 'ok' : 'bad prefix'}`).toBe(`${key}: ok`);
    for (const key of keys.filter((k) => k.endsWith('_one')))
      expect(keys).toContain(key.replace(/_one$/, '_other'));
  });

  it('translates in the chosen language and fills placeholders', () => {
    expect(translate('en', 'tab.today')).toBe('Today');
    expect(translate('hi', 'tab.today')).toBe('आज');
    expect(
      translate('en', 'settings.footer', {
        school: 'Delhi Model Public School',
        version: '1.0.0',
        env: 'production',
      }),
    ).toBe('Delhi Model Public School v1.0.0 · production');
    expect(makeT('hi')('settings.title')).toBe('सेटिंग्स');
    expect(defaultT('common.back')).toBe('Back');
  });

  it('returns the key itself for an unknown key', () => {
    // @ts-expect-error: deliberately not a real key
    expect(defaultT('nope.missing')).toBe('nope.missing');
  });

  it('chooses singular and plural forms', () => {
    expect(pluralForm('en', 1)).toBe('one');
    expect(pluralForm('en', 0)).toBe('other');
    expect(pluralForm('hi', 0)).toBe('one');
    expect(pluralForm('hi', 5)).toBe('other');
  });

  it('has complete month and weekday tables', () => {
    for (const locale of ['en', 'hi'] as const) {
      expect(MONTHS[locale]).toHaveLength(12);
      expect(MONTHS_SHORT[locale]).toHaveLength(12);
      expect(WEEKDAYS[locale]).toHaveLength(7);
      expect(WEEKDAYS_SHORT[locale]).toHaveLength(7);
    }
  });
});

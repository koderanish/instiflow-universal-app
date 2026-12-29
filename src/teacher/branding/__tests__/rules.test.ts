import {
  DEFAULT_BRANDING,
  fromInstitution,
  initialsOf,
  isHexColour,
  isUsableLogo,
  luminance,
  onColour,
} from '../rules';

const PNG = 'data:image/png;base64,iVBORw0KGgo=';

describe('white-label default branding', () => {
  it('is Delhi Model Public School with the bundled crest before sign-in', () => {
    expect(DEFAULT_BRANDING.name).toBe('Delhi Model Public School');
    expect(DEFAULT_BRANDING.shortName).toBe('DMPS');
    expect(DEFAULT_BRANDING.accent).toBe('#FF4F2E');
    expect(DEFAULT_BRANDING.logoUrl).toMatch(/^data:image\/webp;base64,/);
  });

  it('keeps the bundled crest when the institution has no logo of its own', () => {
    const branding = fromInstitution({ name: 'Delhi Model Public School', logo_url: null });
    expect(branding.logoUrl).toBe(DEFAULT_BRANDING.logoUrl);
  });
});

describe('fromInstitution', () => {
  it('takes name and https logo from the signed-in teacher institution', () => {
    expect(
      fromInstitution({ name: ' Green Valley School ', logo_url: 'https://cdn.test/logo.png' }),
    ).toEqual({
      name: 'Green Valley School',
      shortName: 'GV',
      logoUrl: 'https://cdn.test/logo.png',
      accent: DEFAULT_BRANDING.accent,
    });
  });

  it('falls back to the default branding before sign-in or for odd data', () => {
    expect(fromInstitution(null)).toEqual(DEFAULT_BRANDING);
    expect(fromInstitution(undefined)).toEqual(DEFAULT_BRANDING);
    expect(
      fromInstitution({ name: '', logo_url: 'javascript:alert(1)', brand_color: 'red' }),
    ).toEqual(DEFAULT_BRANDING);
  });

  it('only uses a brand colour that is a six digit hex', () => {
    expect(fromInstitution({ name: 'A School', brand_color: '#1a73e8' }).accent).toBe('#1A73E8');
    expect(fromInstitution({ name: 'A School', brand_color: '#fff' }).accent).toBe(
      DEFAULT_BRANDING.accent,
    );
  });
});

describe('logo and colour validation', () => {
  it('rejects svg, plain http and non-strings', () => {
    expect(isUsableLogo('data:image/svg+xml;base64,AAAA')).toBe(false);
    expect(isUsableLogo('http://x.test/a.png')).toBe(false);
    expect(isUsableLogo(42)).toBe(false);
    expect(isUsableLogo('https://x.test/a.png')).toBe(true);
    expect(isUsableLogo(PNG)).toBe(true);
  });

  it('accepts only #RRGGBB', () => {
    expect(isHexColour('#FF4F2E')).toBe(true);
    expect(isHexColour('FF4F2E')).toBe(false);
    expect(isHexColour('#FF4F2')).toBe(false);
  });
});

describe('initialsOf', () => {
  it('uses the first letters of the first two words', () => {
    expect(initialsOf('Green Valley School')).toBe('GV');
    expect(initialsOf('Gis')).toBe('GI');
    expect(initialsOf('   ')).toBe(DEFAULT_BRANDING.shortName);
  });
});

describe('onColour', () => {
  it('uses dark ink on light colours and white on dark ones', () => {
    expect(onColour('#FFD400')).toBe('#1F1B18');
    expect(onColour('#0B2A5B')).toBe('#FFFFFF');
  });

  it('orders luminance', () => {
    expect(luminance('#000000')).toBeLessThan(luminance('#FFFFFF'));
  });
});

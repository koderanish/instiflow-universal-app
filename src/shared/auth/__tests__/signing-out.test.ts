import {
  brandInitials,
  FALLBACK_SIGNING_OUT_BRAND,
  isUsableLogoUrl,
  signingOutBrandFor,
} from '../signing-out';

describe('signingOutBrandFor', () => {
  it('snapshots the school name, initials and logo', () => {
    expect(
      signingOutBrandFor({
        institution: { name: 'Greenfield International School', logo_url: 'https://school.example/logo.png' },
      }),
    ).toEqual({
      name: 'Greenfield International School',
      initials: 'GI',
      logoUrl: 'https://school.example/logo.png',
    });
  });

  it('falls back to InstiFlow with no institution', () => {
    expect(signingOutBrandFor(null)).toEqual(FALLBACK_SIGNING_OUT_BRAND);
    expect(signingOutBrandFor({ institution: null })).toEqual(FALLBACK_SIGNING_OUT_BRAND);
    expect(signingOutBrandFor({ institution: { name: '  ', logo_url: null } })).toEqual(
      FALLBACK_SIGNING_OUT_BRAND,
    );
  });

  it('drops unusable logos but keeps the school name', () => {
    expect(
      signingOutBrandFor({ institution: { name: 'Riverdale School', logo_url: 'http://x.test/l.png' } }),
    ).toEqual({ name: 'Riverdale School', initials: 'RS', logoUrl: null });
    expect(
      signingOutBrandFor({ institution: { name: 'Riverdale School', logo_url: 'not-a-url' } }).logoUrl,
    ).toBeNull();
  });
});

describe('brandInitials', () => {
  it('uses two words, or two letters of one word', () => {
    expect(brandInitials('Green Valley School')).toBe('GV');
    expect(brandInitials('Greenfield')).toBe('GR');
    expect(brandInitials('')).toBe('IF');
  });
});

describe('isUsableLogoUrl', () => {
  it('accepts https and small image data URLs only', () => {
    expect(isUsableLogoUrl('https://school.example/logo.png')).toBe(true);
    expect(isUsableLogoUrl('data:image/png;base64,iVBORw0KGgo=')).toBe(true);
    expect(isUsableLogoUrl('http://school.example/logo.png')).toBe(false);
    expect(isUsableLogoUrl('data:text/html;base64,PHNjcmlwdD4=')).toBe(false);
    expect(isUsableLogoUrl(null)).toBe(false);
    expect(isUsableLogoUrl('')).toBe(false);
  });
});

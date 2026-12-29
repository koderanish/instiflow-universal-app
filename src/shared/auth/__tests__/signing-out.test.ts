import { FALLBACK_SIGNING_OUT_BRAND, signingOutBrandFor } from '../signing-out';

describe('signing-out branding', () => {
  it('falls back to the compiled school crest and name, never neutral InstiFlow', () => {
    expect(FALLBACK_SIGNING_OUT_BRAND.name).toBe('Delhi Model Public School');
    expect(FALLBACK_SIGNING_OUT_BRAND.logoUrl).toMatch(/^data:image\/webp;base64,/);
    expect(signingOutBrandFor(null)).toEqual(FALLBACK_SIGNING_OUT_BRAND);
    expect(signingOutBrandFor({ institution: null })).toEqual(FALLBACK_SIGNING_OUT_BRAND);
  });

  it('keeps the bundled crest when the institution has no logo', () => {
    const brand = signingOutBrandFor({
      institution: { name: 'Delhi Model Public School', logo_url: null },
    });
    expect(brand.logoUrl).toBe(FALLBACK_SIGNING_OUT_BRAND.logoUrl);
  });

  it('uses the institution logo when the backend provides one', () => {
    const brand = signingOutBrandFor({
      institution: { name: 'Delhi Model Public School', logo_url: 'https://cdn.test/logo.png' },
    });
    expect(brand.logoUrl).toBe('https://cdn.test/logo.png');
  });
});

import { makeDarkPalette, makeLightPalette } from '../palette';

describe('staff theme palettes', () => {
  it('builds distinct light and dark surfaces with valid hex accents', () => {
    const light = makeLightPalette('#FF4F2E');
    const dark = makeDarkPalette('#FF4F2E');

    expect(light.bg).toBe('#FAF7F4');
    expect(dark.bg).toBe('#141210');
    expect(light.card).toBe('#FFFFFF');
    expect(dark.card).toBe('#1E1B18');
    expect(light.accent).toBe('#FF4F2E');
    expect(dark.accent).toBe('#FF4F2E');
  });

  it('falls back to default accent when given an invalid colour', () => {
    const dark = makeDarkPalette('not-a-hex');
    expect(dark.accent).toBe('#FF4F2E');
  });
});

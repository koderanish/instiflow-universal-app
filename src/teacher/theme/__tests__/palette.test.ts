import { DEFAULT_ACCENT, luminance, onColour } from '../../branding/rules';
import { darkPalette, lightPalette, makeDarkPalette, makeLightPalette, makeShadows, mix } from '../palette';
import { buildTheme, resolveScheme } from '../provider';
import { isThemedRoute, normalizeRouteName } from '../themed-routes';
import { palette as legacyPalette } from '../colors';

const contrast = (a: string, b: string) => {
  const x = luminance(a);
  const y = luminance(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
};

describe('mix', () => {
  it('blends two colours', () => {
    expect(mix('#000000', '#ffffff', 0)).toBe('#000000');
    expect(mix('#000000', '#ffffff', 1)).toBe('#ffffff');
    expect(mix('#000000', '#ffffff', 0.5)).toBe('#808080');
  });
});

describe('palettes', () => {
  it('light and dark define the same tokens', () => {
    expect(Object.keys(darkPalette).sort()).toEqual(Object.keys(lightPalette).sort());
  });

  it('wears the accent and picks a readable colour on it', () => {
    for (const accent of ['#FF4F2E', '#1A73E8', '#0B2A5B', '#2E7D32']) {
      for (const p of [makeLightPalette(accent), makeDarkPalette(accent)]) {
        expect(p.accent).toBe(accent);
        expect(p.onAccent).toBe(onColour(accent));
        expect(contrast(accent, p.onAccent)).toBeGreaterThanOrEqual(4.5);
      }
    }
  });

  it('falls back to the default accent for a bad value', () => {
    expect(makeLightPalette('red').accent).toBe(DEFAULT_ACCENT);
    expect(makeDarkPalette('').accent).toBe(DEFAULT_ACCENT);
  });

  it('keeps body text readable in both schemes', () => {
    for (const p of [lightPalette, darkPalette]) {
      expect(contrast(p.ink, p.bg)).toBeGreaterThanOrEqual(7);
      expect(contrast(p.muted, p.card)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(p.accentInk, p.accentTint)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(p.badFg, p.badBg)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(p.goodFg, p.goodBg)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(p.warnFg, p.warnBg)).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('never uses pure black as the dark background', () => {
    expect(darkPalette.bg).not.toBe('#000000');
  });

  it('shadows are subtle in light and handled by the surface in dark', () => {
    expect(makeShadows(false).card.elevation).toBeGreaterThan(0);
    expect(makeShadows(true).card.elevation).toBe(0);
  });
});

describe('theme resolution', () => {
  it('follows the phone for system and obeys an explicit choice', () => {
    expect(resolveScheme('system', 'dark')).toBe('dark');
    expect(resolveScheme('system', 'light')).toBe('light');
    expect(resolveScheme('system', null)).toBe('light');
    expect(resolveScheme('light', 'dark')).toBe('light');
    expect(resolveScheme('dark', 'light')).toBe('dark');
  });

  it('builds a theme with the matching palette', () => {
    const dark = buildTheme('system', 'dark', '#1A73E8');
    expect(dark.isDark).toBe(true);
    expect(dark.colors.bg).toBe(darkPalette.bg);
    expect(dark.colors.accent).toBe('#1A73E8');
    expect(buildTheme('light', 'dark').isDark).toBe(false);
  });
});

describe('legacy palette', () => {
  it('maps the old tokens onto the new light design', () => {
    expect(legacyPalette.background.default).toBe(lightPalette.bg);
    expect(legacyPalette.primary.default).toBe(lightPalette.accent);
    expect(legacyPalette.text.primary).toBe(lightPalette.ink);
  });
});

describe('themed routes', () => {
  it('treats index and folder routes alike', () => {
    expect(normalizeRouteName('settings/index')).toBe('settings');
    expect(normalizeRouteName('classes/[id]')).toBe('classes/[id]');
    expect(normalizeRouteName('index')).toBe('index');
  });

  it('lets groups and converted screens follow the theme, and pins the rest', () => {
    expect(isThemedRoute('(tabs)')).toBe(true);
    expect(isThemedRoute('settings/index')).toBe(true);
    expect(isThemedRoute('attendance/index')).toBe(true);
    expect(isThemedRoute('some-unconverted-screen')).toBe(false);
  });
});

import { onColour } from '@staff/branding/rules';

const channel = (hex: string, shift: number) => parseInt(hex.slice(shift, shift + 2), 16);

export const mix = (from: string, to: string, k: number): string => {
  const f = from.replace('#', '');
  const t = to.replace('#', '');
  const ch = (shift: number) => Math.round(channel(f, shift) + (channel(t, shift) - channel(f, shift)) * k);
  return `#${[0, 2, 4].map((s) => ch(s).toString(16).padStart(2, '0')).join('')}`;
};

const safeAccent = (hex: string): string => (/^#[0-9a-fA-F]{6}$/.test(hex) ? hex : '#FF4F2E');

export type Palette = {
  bg: string;
  card: string;
  ink: string;
  muted: string;
  faint: string;
  border: string;
  divider: string;
  accent: string;
  /** Text colour on the accent: dark ink or white, whichever reads better on the school's colour. */
  onAccent: string;
  accentInk: string;
  accentTint: string;
  goodBg: string;
  goodFg: string;
  goodDot: string;
  warnBg: string;
  warnFg: string;
  badBg: string;
  badFg: string;
  /** Dim layer behind sheets and dialogs. */
  scrim: string;
};

/** Colours are the approved Parents design. The accent is the school's own. */
export const makeLightPalette = (accent: string): Palette => {
  const base = safeAccent(accent);
  return {
  bg: '#FAF7F4',
  card: '#FFFFFF',
  ink: '#1F1B18',
  muted: '#6F665F',
  faint: '#8A8179',
  border: '#EFE8E2',
  divider: '#F3EDE8',
  accent: base,
  onAccent: onColour(base),
  accentInk: mix(base, '#000000', 0.32),
  accentTint: mix(base, '#ffffff', 0.88),
  goodBg: '#E7F4EC',
  goodFg: '#1E7A4C',
  goodDot: '#1F9D63',
  warnBg: '#FFF1DB',
  warnFg: '#8F5300',
  badBg: '#FDE8EB',
  badFg: '#B4233A',
  scrim: 'rgba(31, 27, 24, 0.45)',
  };
};

/** Warm dark palette matching the Teacher App dark theme so Staff & Teacher share one visual system. */
export const makeDarkPalette = (accent: string): Palette => {
  const base = safeAccent(accent);
  return {
    bg: '#141210',
    card: '#1E1B18',
    ink: '#F5EFEA',
    muted: '#A69D95',
    faint: '#7E756E',
    border: '#2D2824',
    divider: '#25211D',
    accent: base,
    onAccent: onColour(base),
    accentInk: mix(base, '#FFFFFF', 0.35),
    accentTint: mix(base, '#1E1B18', 0.8),
    goodBg: '#163024',
    goodFg: '#6EDB9E',
    goodDot: '#34C77B',
    warnBg: '#362712',
    warnFg: '#F5B959',
    badBg: '#3A1920',
    badFg: '#FF7A8F',
    scrim: 'rgba(0, 0, 0, 0.68)',
  };
};

export type Shadows = {
  card: {
    shadowColor: string;
    shadowOpacity: number;
    shadowRadius: number;
    shadowOffset: { width: number; height: number };
    elevation: number;
  };
};

/** In dark mode shadows barely show, so the lift comes from the lighter card surface instead. */
export const makeShadows = (isDark: boolean): Shadows => ({
  card: {
    shadowColor: isDark ? '#000000' : '#1F1B18',
    shadowOpacity: isDark ? 0.4 : 0.05,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: isDark ? 0 : 2,
  },
});

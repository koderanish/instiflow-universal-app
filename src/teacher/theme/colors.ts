import { DEFAULT_ACCENT } from '../branding/rules';

import { makeLightPalette, mix } from './palette';

const light = makeLightPalette(DEFAULT_ACCENT);

/**
 * @deprecated LEGACY, light colours only and fixed at import time. Kept so screens that have not been converted yet
 * keep compiling and look like the new design in light mode. New code: `useTheme().colors` or `useStyles`.
 */
export const palette = {
  white: '#FFFFFF',
  black: light.ink,

  primary: {
    default: light.accent,
    pressed: light.accentInk,
    soft: light.accentTint,
  },

  text: {
    primary: light.ink,
    secondary: light.muted,
    muted: light.faint,
    inverse: '#FFFFFF',
  },

  border: {
    default: light.border,
    strong: mix(light.border, light.ink, 0.08),
  },

  background: {
    default: light.bg,
    surface: light.card,
    muted: light.divider,
    dark: light.ink,
  },

  success: { default: light.goodFg, soft: light.goodBg },
  warning: { default: light.warnFg, soft: light.warnBg },
  danger: { default: light.badFg, soft: light.badBg },
  info: { default: light.accentInk, soft: light.accentTint },

  accents: {
    purple: '#7B61FF',
    violet: '#7C3AED',
    emerald: light.goodDot,
    rose: light.badFg,
    amber: '#F59E0B',
  },
} as const;

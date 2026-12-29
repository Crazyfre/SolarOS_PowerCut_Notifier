// SolarGuard Design System — Twilight palette ("Luminous Dark")
// Deep twilight slate with layered glass surfaces, crisp specular hairlines,
// and warm Helios gold accents.

import type { ThemeColors, ThemeMotion, ThemeShadows } from './types';

const colors: ThemeColors = {
  // Elevation ramp — deep twilight slate, lifted with luminous contrast
  background: '#0E1420',
  surface1: '#161F30',
  surface2: '#1F2B42',
  surface3: '#263450',

  border: 'rgba(255, 255, 255, 0.09)',
  borderStrong: 'rgba(255, 255, 255, 0.16)',
  divider: 'rgba(255, 255, 255, 0.07)',

  textPrimary: '#F3F6FB',
  textSecondary: '#94A3BC',
  textDisabled: '#5E6E8A',
  textInverse: '#0E1420',

  // Brand / Helios Gold
  brand: '#F7B033',
  brandBright: '#FFD06B',
  brandDim: '#B87C16',
  brandFill: 'rgba(247, 176, 51, 0.14)',
  brandBorder: 'rgba(247, 176, 51, 0.34)',

  // Success — Photovoltaic Emerald
  success: '#2BD48F',
  successText: '#55E4A9',
  successFill: 'rgba(43, 212, 143, 0.12)',
  successBorder: 'rgba(43, 212, 143, 0.34)',

  // Warning — Lantern Ochre
  warning: '#F59442',
  warningText: '#FFB06C',
  warningFill: 'rgba(245, 148, 66, 0.13)',
  warningBorder: 'rgba(245, 148, 66, 0.36)',

  // Danger — Beacon Crimson
  danger: '#F05252',
  dangerText: '#FF7A7A',
  dangerFill: 'rgba(240, 82, 82, 0.14)',
  dangerBorder: 'rgba(240, 82, 82, 0.40)',

  // Info — Cobalt Current
  info: '#5B9BFF',
  infoText: '#84B5FF',
  infoFill: 'rgba(91, 155, 255, 0.13)',
  infoBorder: 'rgba(91, 155, 255, 0.35)',

  // Energy flow
  charge: '#5B9BFF',
  chargeText: '#84B5FF',
  discharge: '#F06B9B',
  dischargeText: '#F892B7',

  glassFill: 'rgba(255, 255, 255, 0.06)',
  overlay: 'rgba(5, 8, 16, 0.72)',
  tabBarBg: 'rgba(22, 31, 48, 0.95)',
  tabBarBorder: 'rgba(255, 255, 255, 0.10)',
  tabBarActivePill: 'rgba(247, 176, 51, 0.16)',

  // Horizon aura tones
  auraSolar: '#F7B033',
  auraGrid: '#2BD48F',
  auraBattery: '#F59442',
  auraCritical: '#F05252',
};

export const motion: ThemeMotion = {
  durationFast: 150,
  durationBase: 240,
  durationSlow: 380,
  breatheDuration: 2200,
  breatheScale: 1.06,
  flowSpeed: 52,
};

export const shadows: ThemeShadows = {
  card: {
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.24,
    shadowRadius: 12,
    elevation: 3,
  },
  raised: {
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.32,
    shadowRadius: 16,
    elevation: 6,
  },
  sheet: {
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: -8 },
    shadowOpacity: 0.45,
    shadowRadius: 24,
    elevation: 16,
  },
  tabBar: {
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.40,
    shadowRadius: 22,
    elevation: 12,
  },
  glow: (color: string) => ({
    shadowColor: color,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.38,
    shadowRadius: 14,
    elevation: 8,
  }),
};

export const darkTheme = {
  name: 'dark' as const,
  dark: true,
  colors,
  motion,
  shadows,
};

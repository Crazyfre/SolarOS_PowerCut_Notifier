// SolarGuard Design System — AMOLED palette
// Pure black base for OLED panels. Elevation is carried by crisp hairlines
// and subtly-lifted obsidian surfaces.

import type { ThemeColors, ThemeShadows } from './types';
import { motion } from './dark';

const colors: ThemeColors = {
  background: '#000000',
  surface1: '#0B0F17',
  surface2: '#131A26',
  surface3: '#1B2436',

  border: 'rgba(255, 255, 255, 0.11)',
  borderStrong: 'rgba(255, 255, 255, 0.19)',
  divider: 'rgba(255, 255, 255, 0.08)',

  textPrimary: '#F3F6FB',
  textSecondary: '#8E9DB5',
  textDisabled: '#59657E',
  textInverse: '#0A0A0A',

  brand: '#F7B033',
  brandBright: '#FFD06B',
  brandDim: '#B87C16',
  brandFill: 'rgba(247, 176, 51, 0.14)',
  brandBorder: 'rgba(247, 176, 51, 0.36)',

  success: '#2BD48F',
  successText: '#55E4A9',
  successFill: 'rgba(43, 212, 143, 0.11)',
  successBorder: 'rgba(43, 212, 143, 0.36)',

  warning: '#F59442',
  warningText: '#FFB06C',
  warningFill: 'rgba(245, 148, 66, 0.11)',
  warningBorder: 'rgba(245, 148, 66, 0.38)',

  danger: '#F05252',
  dangerText: '#FF7A7A',
  dangerFill: 'rgba(240, 82, 82, 0.12)',
  dangerBorder: 'rgba(240, 82, 82, 0.42)',

  info: '#5B9BFF',
  infoText: '#84B5FF',
  infoFill: 'rgba(91, 155, 255, 0.11)',
  infoBorder: 'rgba(91, 155, 255, 0.36)',

  charge: '#5B9BFF',
  chargeText: '#84B5FF',
  discharge: '#F06B9B',
  dischargeText: '#F892B7',

  glassFill: 'rgba(255, 255, 255, 0.06)',
  overlay: 'rgba(0, 0, 0, 0.80)',
  tabBarBg: 'rgba(13, 18, 28, 0.96)',
  tabBarBorder: 'rgba(255, 255, 255, 0.13)',
  tabBarActivePill: 'rgba(247, 176, 51, 0.16)',

  auraSolar: '#F7B033',
  auraGrid: '#2BD48F',
  auraBattery: '#F59442',
  auraCritical: '#F05252',
};

const shadows: ThemeShadows = {
  card: { elevation: 0 },
  raised: {
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.35,
    shadowRadius: 8,
    elevation: 4,
  },
  sheet: {
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: -8 },
    shadowOpacity: 0.55,
    shadowRadius: 24,
    elevation: 16,
  },
  tabBar: {
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.6,
    shadowRadius: 20,
    elevation: 10,
  },
  glow: (color: string) => ({
    shadowColor: color,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.45,
    shadowRadius: 14,
    elevation: 8,
  }),
};

export const amoledTheme = {
  name: 'amoled' as const,
  dark: true,
  colors,
  motion,
  shadows,
};

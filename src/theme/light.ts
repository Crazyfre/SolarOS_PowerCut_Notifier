// SolarGuard Design System — Daylight palette ("Helios Instrument")
// Crisp architectural mineral-sky canvas with porcelain elevated surfaces,
// photovoltaic gold, and high-legibility silicon ink.

import type { ThemeColors, ThemeShadows } from './types';
import { motion } from './dark';

const colors: ThemeColors = {
  // Architectural daylight ramp
  background: '#F4F7FA',
  surface1: '#FFFFFF',
  surface2: '#EBF0F6',
  surface3: '#FFFFFF',

  border: 'rgba(15, 23, 42, 0.08)',
  borderStrong: 'rgba(15, 23, 42, 0.16)',
  divider: 'rgba(15, 23, 42, 0.07)',

  textPrimary: '#0F172A',
  textSecondary: '#54647B',
  textDisabled: '#94A3B8',
  textInverse: '#FFFFFF',

  // Brand / Helios Gold
  brand: '#D9820B',
  brandBright: '#B86904',
  brandDim: '#F59E0B',
  brandFill: 'rgba(217, 130, 11, 0.11)',
  brandBorder: 'rgba(217, 130, 11, 0.28)',

  // Success — Photovoltaic Emerald
  success: '#0E9F6E',
  successText: '#087A54',
  successFill: 'rgba(14, 159, 110, 0.10)',
  successBorder: 'rgba(14, 159, 110, 0.26)',

  // Warning — Lantern Ochre
  warning: '#D96B1A',
  warningText: '#B45309',
  warningFill: 'rgba(217, 107, 26, 0.11)',
  warningBorder: 'rgba(217, 107, 26, 0.28)',

  // Danger — Beacon Crimson
  danger: '#DC2626',
  dangerText: '#B91C1C',
  dangerFill: 'rgba(220, 38, 38, 0.09)',
  dangerBorder: 'rgba(220, 38, 38, 0.26)',

  // Info — Cobalt Current
  info: '#2563EB',
  infoText: '#1D4ED8',
  infoFill: 'rgba(37, 99, 235, 0.10)',
  infoBorder: 'rgba(37, 99, 235, 0.26)',

  // Energy flow
  charge: '#2563EB',
  chargeText: '#1D4ED8',
  discharge: '#D9467A',
  dischargeText: '#BE185D',

  glassFill: 'rgba(15, 23, 42, 0.04)',
  overlay: 'rgba(15, 23, 42, 0.42)',
  tabBarBg: 'rgba(255, 255, 255, 0.96)',
  tabBarBorder: 'rgba(15, 23, 42, 0.08)',
  tabBarActivePill: 'rgba(217, 130, 11, 0.13)',

  // Horizon aura tones
  auraSolar: '#F59E0B',
  auraGrid: '#0E9F6E',
  auraBattery: '#D96B1A',
  auraCritical: '#DC2626',
};

const shadows: ThemeShadows = {
  card: {
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.05,
    shadowRadius: 14,
    elevation: 2,
  },
  raised: {
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.08,
    shadowRadius: 20,
    elevation: 5,
  },
  sheet: {
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: -8 },
    shadowOpacity: 0.14,
    shadowRadius: 24,
    elevation: 16,
  },
  tabBar: {
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.10,
    shadowRadius: 24,
    elevation: 10,
  },
  glow: (color: string) => ({
    shadowColor: color,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.22,
    shadowRadius: 14,
    elevation: 6,
  }),
};

export const lightTheme = {
  name: 'light' as const,
  dark: false,
  colors,
  motion,
  shadows,
};

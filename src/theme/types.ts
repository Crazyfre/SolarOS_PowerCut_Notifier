// SolarGuard Design System — semantic token contract.
// Every palette (light, dark, amoled) implements this interface so components
// never reference raw palette values directly.

export type ThemeMode = 'system' | 'light' | 'dark' | 'amoled';

export interface ThemeColors {
  // Base surfaces (elevation ramp: background < surface1 < surface2 < surface3)
  background: string;
  surface1: string;
  surface2: string;
  surface3: string;

  // Hairlines & separators
  border: string;
  borderStrong: string;
  divider: string;

  // Content
  textPrimary: string;
  textSecondary: string;
  textDisabled: string;
  textInverse: string; // text on solid brand/status fills

  // Brand / solar — interactive identity. Never a status color.
  brand: string;
  brandBright: string;
  brandDim: string;
  brandFill: string;
  brandBorder: string;

  // Status — one job each
  success: string;
  successText: string;
  successFill: string;
  successBorder: string;

  warning: string;
  warningText: string;
  warningFill: string;
  warningBorder: string;

  danger: string;
  dangerText: string;
  dangerFill: string;
  dangerBorder: string;

  info: string;
  infoText: string;
  infoFill: string;
  infoBorder: string;

  // Energy flow semantics
  charge: string; // battery charging / import (cobalt family)
  chargeText: string;
  discharge: string; // battery discharging (rose family)
  dischargeText: string;

  // Glass, overlays & floating navigation chrome
  glassFill: string;
  overlay: string;
  tabBarBg: string;
  tabBarBorder: string;
  tabBarActivePill: string;

  // Ambient live horizon aura hues
  auraSolar: string;
  auraGrid: string;
  auraBattery: string;
  auraCritical: string;
}

export interface ThemeMotion {
  durationFast: number;
  durationBase: number;
  durationSlow: number;
  breatheDuration: number;
  breatheScale: number;
  flowSpeed: number;
}

export interface ThemeShadows {
  card: object;
  raised: object;
  sheet: object;
  tabBar: object;
  glow: (color: string) => object;
}

export interface AppTheme {
  name: 'dark' | 'amoled' | 'light';
  dark: boolean;
  colors: ThemeColors;
  motion: ThemeMotion;
  shadows: ThemeShadows;
}

// SolarGuard Design System — public entry
//
// Import surface for the rest of the app:
//   import { useTheme, useThemeControl, AppTheme, Typography, Spacing, BorderRadius, PAGE_GUTTER } from '../theme';
//
// Components resolve colors via useTheme() — never import a palette module directly.

export { ThemeProvider, useTheme, useThemeControl } from './ThemeProvider';
export type { AppTheme, ThemeColors, ThemeMotion, ThemeShadows, ThemeMode } from './types';
export { lightTheme } from './light';
export { darkTheme } from './dark';
export { amoledTheme } from './amoled';

export { Typography, TextStyles, FontResources } from './typography';
export { Spacing, BorderRadius, PAGE_GUTTER } from './scales';

// withAlpha — converts a #RRGGBB hex + 0–100 opacity into an rgba string.
export function withAlpha(hex: string, opacityPercent: number): string {
  const h = hex.replace('#', '');
  if (h.length !== 6) return hex;
  const r = parseInt(h.slice(0, 2), 16);
  const g = parseInt(h.slice(2, 4), 16);
  const b = parseInt(h.slice(4, 6), 16);
  const a = Math.max(0, Math.min(1, opacityPercent / 100));
  return `rgba(${r}, ${g}, ${b}, ${a})`;
}

// Static palette for non-React services (notification colors match the app's status hues).
export { serviceColors } from './serviceColors';

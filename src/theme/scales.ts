// SolarGuard Design System — shared scales
// Pure 4pt spacing grid + hierarchical corner radius ramp:
//   stage (28) > card (20) > md/lg controls (10-14) > pills (9999)

export const Spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  base: 16,
  lg: 20,
  xl: 24,
  '2xl': 32,
  '3xl': 40,
  '4xl': 48,
  '5xl': 64,
};

export const BorderRadius = {
  sm: 6,
  md: 10,
  lg: 14,
  xl: 18,
  card: 20,
  '2xl': 24,
  stage: 28,
  full: 9999,
};

// Standard horizontal page gutter for all screens.
export const PAGE_GUTTER = Spacing.lg; // 20 — crisp edge breathing room without squishing content

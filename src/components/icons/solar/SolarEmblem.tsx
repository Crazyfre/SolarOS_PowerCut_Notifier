// SolarEmblem — Rising sun arc over a precision architectural shield & horizon datum.
// Used on Splash, Login, and About screens.

import React, { useId } from 'react';
import Svg, { Circle, Defs, LinearGradient, Path, Stop } from 'react-native-svg';
import { useTheme } from '../../../theme';

interface SolarEmblemProps {
  size?: number;
  color?: string;
  accentColor?: string;
}

export function SolarEmblem({ size = 48, color, accentColor }: SolarEmblemProps) {
  const { colors } = useTheme();
  const rawId = useId();
  const gradId = `solar-emblem-${rawId.replace(/[^a-zA-Z0-9_-]/g, '')}`;

  const primary = color ?? colors.brand;
  const bright = accentColor ?? colors.brandBright;
  const stopStart = accentColor ?? colors.brandBright;

  return (
    <Svg width={size} height={size} viewBox="0 0 48 48" fill="none" accessibilityLabel="SolarGuard emblem">
      <Defs>
        <LinearGradient id={gradId} x1="12" y1="6" x2="36" y2="42" gradientUnits="userSpaceOnUse">
          <Stop offset="0%" stopColor={stopStart} />
          <Stop offset="100%" stopColor={primary} />
        </LinearGradient>
      </Defs>

      {/* Calibrated aura ring + cardinal zenith ticks */}
      <Circle cx="24" cy="24" r="21.5" stroke={primary} strokeOpacity={0.22} strokeWidth={1.25} />
      <Circle cx="24" cy="24" r="18.2" stroke={primary} strokeOpacity={0.11} strokeWidth={1} strokeDasharray="2.5 3.5" />
      <Path
        d="M24 1.5V3.6M44.4 24H46.5M1.5 24H3.6"
        stroke={primary}
        strokeOpacity={0.35}
        strokeWidth={1.4}
        strokeLinecap="round"
      />

      {/* Precision shield silhouette */}
      <Path
        d="M24 7.5L36.5 12.2V23.2C36.5 31.8 31 37.8 24 40.6C17 37.8 11.5 31.8 11.5 23.2V12.2L24 7.5Z"
        fill={`url(#${gradId})`}
        fillOpacity={0.16}
        stroke={`url(#${gradId})`}
        strokeWidth={2.1}
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* Rising sun arc + core */}
      <Path d="M17.2 26.2A6.8 6.8 0 0 1 30.8 26.2Z" fill={bright} fillOpacity={0.26} />
      <Path
        d="M17.2 26.2A6.8 6.8 0 0 1 30.8 26.2"
        stroke={`url(#${gradId})`}
        strokeWidth={2.1}
        strokeLinecap="round"
      />
      <Path d="M20.8 26.2A3.2 3.2 0 0 1 27.2 26.2Z" fill={primary} />

      {/* 3 zenith rays */}
      <Path
        d="M24 13.6V16.2M17.2 16.6L18.9 18.3M30.8 16.6L29.1 18.3"
        stroke={stopStart}
        strokeWidth={1.9}
        strokeLinecap="round"
      />

      {/* Horizon datum & lower reflection bands */}
      <Path d="M14.5 26.2H33.5" stroke={`url(#${gradId})`} strokeWidth={2.1} strokeLinecap="round" />
      <Path d="M17.8 30.4H30.2" stroke={primary} strokeOpacity={0.55} strokeWidth={1.75} strokeLinecap="round" />
      <Path d="M20.8 34.4H27.2" stroke={primary} strokeOpacity={0.35} strokeWidth={1.6} strokeLinecap="round" />
    </Svg>
  );
}

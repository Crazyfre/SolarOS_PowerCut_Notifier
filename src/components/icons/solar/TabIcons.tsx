// Tier 2 Duotone Bottom Navigation Tab Icons — Overview, Outages, Energy.
// Inactive: crisp 1.75px outline. Active: translucent duotone fill + 2px stroke.

import React from 'react';
import Svg, { Circle, Path, Rect } from 'react-native-svg';

interface TabIconProps {
  size?: number;
  color: string;
  active?: boolean;
}

export function TabOverviewIcon({ size = 22, color, active = false }: TabIconProps) {
  const sw = active ? 2 : 1.75;
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Circle
        cx={12}
        cy={12}
        r={8.75}
        fill={active ? color : 'none'}
        fillOpacity={active ? 0.16 : 0}
        stroke={color}
        strokeWidth={sw}
      />
      <Path
        d="M8 14.4A4 4 0 0 1 16 14.4Z"
        fill={active ? color : 'none'}
        fillOpacity={active ? 0.32 : 0}
      />
      <Path d="M8 14.4A4 4 0 0 1 16 14.4" stroke={color} strokeWidth={sw} strokeLinecap="round" />
      <Path d="M3.7 14.4H20.3" stroke={color} strokeWidth={sw} strokeLinecap="round" />
      <Path
        d="M12 6.5V8.1M7.7 8.4L8.8 9.5M16.3 8.4L15.2 9.5"
        stroke={color}
        strokeWidth={active ? 1.85 : 1.65}
        strokeLinecap="round"
      />
      <Path
        d="M9.2 17.4H14.8"
        stroke={color}
        strokeWidth={active ? 1.8 : 1.6}
        strokeOpacity={0.72}
        strokeLinecap="round"
      />
    </Svg>
  );
}

export function TabOutagesIcon({ size = 22, color, active = false }: TabIconProps) {
  const sw = active ? 2 : 1.75;
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M12 3.1L19.4 6V12C19.4 16.7 16.2 19.9 12 21.3C7.8 19.9 4.6 16.7 4.6 12V6L12 3.1Z"
        fill={active ? color : 'none'}
        fillOpacity={active ? 0.2 : 0}
        stroke={color}
        strokeWidth={sw}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Path
        d="M7.6 12.4H9.8L11.1 9.1L13 15.3L14.3 12.4H16.4"
        stroke={color}
        strokeWidth={active ? 1.95 : 1.7}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

export function TabEnergyIcon({ size = 22, color, active = false }: TabIconProps) {
  const sw = active ? 1.95 : 1.75;
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Rect
        x={4.2}
        y={14.5}
        width={3.8}
        height={5.7}
        rx={1.15}
        fill={active ? color : 'none'}
        fillOpacity={active ? 0.2 : 0}
        stroke={color}
        strokeWidth={sw}
        strokeLinejoin="round"
      />
      <Rect
        x={10.1}
        y={11.1}
        width={3.8}
        height={9.1}
        rx={1.15}
        fill={active ? color : 'none'}
        fillOpacity={active ? 0.26 : 0}
        stroke={color}
        strokeWidth={sw}
        strokeLinejoin="round"
      />
      <Rect
        x={16}
        y={7.7}
        width={3.8}
        height={12.5}
        rx={1.15}
        fill={active ? color : 'none'}
        fillOpacity={active ? 0.34 : 0}
        stroke={color}
        strokeWidth={sw}
        strokeLinejoin="round"
      />
      <Path
        d="M4.8 10.7C8.4 10 11.4 7.7 15.2 4.9"
        stroke={color}
        strokeWidth={active ? 1.9 : 1.7}
        strokeLinecap="round"
      />
      <Circle
        cx={17.9}
        cy={4.2}
        r={1.45}
        fill={active ? color : 'none'}
        stroke={color}
        strokeWidth={active ? 1.4 : 1.5}
      />
    </Svg>
  );
}

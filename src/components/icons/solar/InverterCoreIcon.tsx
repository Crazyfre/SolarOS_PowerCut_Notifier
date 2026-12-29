// InverterCoreIcon — Architectural hybrid inverter router housing (AC sine wave + DC rail).

import React from 'react';
import Svg, { Path, Rect } from 'react-native-svg';

interface InverterCoreIconProps {
  size?: number;
  color: string;
}

export function InverterCoreIcon({ size = 24, color }: InverterCoreIconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Rect
        x={3}
        y={3}
        width={18}
        height={18}
        rx={4.4}
        fill={color}
        fillOpacity={0.14}
        stroke={color}
        strokeWidth={1.85}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Rect x={5.4} y={5.4} width={13.2} height={6.6} rx={2} fill={color} fillOpacity={0.13} />
      <Path
        d="M6.8 8.7C8 6.1 10.2 6.1 12 8.7C13.8 11.3 16 11.3 17.2 8.7"
        stroke={color}
        strokeWidth={1.85}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Path d="M6.8 14.8H17.2" stroke={color} strokeWidth={1.85} strokeLinecap="round" />
      <Path
        d="M6.8 17.7H8.9M10.95 17.7H13.05M15.1 17.7H17.2"
        stroke={color}
        strokeWidth={1.75}
        strokeLinecap="round"
      />
    </Svg>
  );
}

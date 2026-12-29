// RupeeSparkIcon — Geometric squircle medallion with crisp ₹ glyph & solar spark notch.

import React from 'react';
import Svg, { Path, Rect } from 'react-native-svg';

interface RupeeSparkIconProps {
  size?: number;
  color: string;
}

export function RupeeSparkIcon({ size = 24, color }: RupeeSparkIconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Rect x={3.2} y={3.2} width={17.6} height={17.6} rx={4.8} fill={color} fillOpacity={0.16} />
      <Path
        d="M14.2 3.2H8C5.35 3.2 3.2 5.35 3.2 8V16C3.2 18.65 5.35 20.8 8 20.8H16C18.65 20.8 20.8 18.65 20.8 16V9.8"
        stroke={color}
        strokeWidth={1.85}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Path
        d="M18.5 2.4L19.2 4.8L21.6 5.5L19.2 6.2L18.5 8.6L17.8 6.2L15.4 5.5L17.8 4.8L18.5 2.4Z"
        fill={color}
      />
      <Path d="M8.3 8.4H15.1" stroke={color} strokeWidth={1.75} strokeLinecap="round" />
      <Path d="M8.3 11.2H15.1" stroke={color} strokeWidth={1.75} strokeLinecap="round" />
      <Path
        d="M10.4 8.4C12.3 8.4 13.4 9.5 13.4 11.2C13.4 12.9 12.2 14 9.8 14H8.6L13.7 17.5"
        stroke={color}
        strokeWidth={1.8}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

// PvArrayIcon — Perspective-tapered 2x3 photovoltaic array with zenith sun rays when producing.

import React from 'react';
import Svg, { Path } from 'react-native-svg';

interface PvArrayIconProps {
  size?: number;
  color: string;
  active?: boolean;
}

export function PvArrayIcon({ size = 24, color, active = true }: PvArrayIconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      {active ? (
        <>
          <Path d="M9.3 7.2A2.7 2.7 0 0 1 14.7 7.2Z" fill={color} fillOpacity={0.28} />
          <Path d="M9.3 7.2A2.7 2.7 0 0 1 14.7 7.2" stroke={color} strokeWidth={1.65} strokeLinecap="round" />
          <Path
            d="M12 2.2V3.3M7.4 3.9L8.2 4.7M16.6 3.9L15.8 4.7"
            stroke={color}
            strokeWidth={1.65}
            strokeLinecap="round"
          />
        </>
      ) : null}

      {/* Angled PV array trapezoid */}
      <Path
        d="M5.6 9.8H18.4L21 18.4H3L5.6 9.8Z"
        fill={color}
        fillOpacity={active ? 0.18 : 0.07}
        stroke={color}
        strokeWidth={1.8}
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {active ? (
        <Path d="M8.8 9.8H12L9.4 18.4H6.2L8.8 9.8Z" fill={color} fillOpacity={0.16} />
      ) : null}

      {/* 2x3 crystalline cell grid */}
      <Path
        d="M4.3 14.1H19.7"
        stroke={color}
        strokeWidth={1.35}
        strokeLinecap="round"
        strokeOpacity={active ? 0.88 : 0.65}
      />
      <Path
        d="M9.85 9.8L9 18.4M14.15 9.8L15 18.4"
        stroke={color}
        strokeWidth={1.35}
        strokeLinecap="round"
        strokeOpacity={active ? 0.88 : 0.65}
      />

      {/* Mounting stanchion */}
      <Path
        d="M12 18.4V21.2M8.8 21.2H15.2"
        stroke={color}
        strokeWidth={1.75}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

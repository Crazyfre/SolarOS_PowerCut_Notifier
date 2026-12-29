// HomeLoadIcon — Modern gable-roof home with a warm illuminated duotone window when drawing load.

import React from 'react';
import Svg, { Path, Rect } from 'react-native-svg';

interface HomeLoadIconProps {
  size?: number;
  color: string;
  active?: boolean;
  windowColor?: string;
}

export function HomeLoadIcon({ size = 24, color, active = true, windowColor = '#F59E0B' }: HomeLoadIconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M5.2 9.4L12 4L18.8 9.4V19.6C18.8 20.15 18.35 20.6 17.8 20.6H6.2C5.65 20.6 5.2 20.15 5.2 19.6V9.4Z"
        fill={color}
        fillOpacity={active ? 0.13 : 0.06}
      />
      <Path
        d="M2.8 10.7L12 3.4L21.2 10.7"
        stroke={color}
        strokeWidth={1.9}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Path
        d="M5.2 9.3V19.4C5.2 20.06 5.74 20.6 6.4 20.6H17.6C18.26 20.6 18.8 20.06 18.8 19.4V9.3"
        stroke={color}
        strokeWidth={1.85}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Rect
        x={8.8}
        y={11.8}
        width={6.4}
        height={5.4}
        rx={1.2}
        fill={active ? windowColor : 'none'}
        fillOpacity={active ? 0.32 : 0}
        stroke={active ? windowColor : color}
        strokeWidth={1.55}
        strokeLinejoin="round"
        strokeOpacity={active ? 1 : 0.65}
      />
      <Path
        d="M12 11.8V17.2M8.8 14.5H15.2"
        stroke={active ? windowColor : color}
        strokeWidth={1.15}
        strokeOpacity={active ? 0.85 : 0.45}
      />
    </Svg>
  );
}

// GridPylonIcon — Minimalist high-voltage transmission tower with masked outage slash.

import React, { useId } from 'react';
import Svg, { Circle, Defs, G, Mask, Path, Rect } from 'react-native-svg';

interface GridPylonIconProps {
  size?: number;
  color: string;
  online?: boolean;
}

export function GridPylonIcon({ size = 24, color, online = true }: GridPylonIconProps) {
  const rawId = useId();
  const maskId = `grid-pylon-mask-${rawId.replace(/[^a-zA-Z0-9_-]/g, '')}`;

  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      {!online ? (
        <Defs>
          <Mask id={maskId}>
            <Rect x={0} y={0} width={24} height={24} fill="white" />
            <Path d="M3.5 3.5L20.5 20.5" stroke="black" strokeWidth={4.4} strokeLinecap="round" />
          </Mask>
        </Defs>
      ) : null}

      <G mask={!online ? `url(#${maskId})` : undefined} opacity={!online ? 0.68 : 1}>
        <Path d="M12 3.2L16.9 20.8H7.1L12 3.2Z" fill={color} fillOpacity={online ? 0.18 : 0.12} />
        <Path
          d="M12 2.8L6.8 21M12 2.8L17.2 21"
          stroke={color}
          strokeWidth={1.85}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <Path d="M6.2 7.6H17.8" stroke={color} strokeWidth={1.75} strokeLinecap="round" />
        <Path d="M4.2 12.2H19.8" stroke={color} strokeWidth={1.75} strokeLinecap="round" />
        <Circle cx={6.2} cy={9.5} r={0.95} fill={color} />
        <Circle cx={17.8} cy={9.5} r={0.95} fill={color} />
        <Circle cx={4.2} cy={14.2} r={0.95} fill={color} />
        <Circle cx={19.8} cy={14.2} r={0.95} fill={color} />
        <Path
          d="M8.5 15.2L16.8 19.8M15.5 15.2L7.2 19.8"
          stroke={color}
          strokeWidth={1.35}
          strokeLinecap="round"
          strokeOpacity={0.85}
        />
      </G>

      {!online ? (
        <Path d="M4 4L20 20" stroke={color} strokeWidth={2} strokeLinecap="round" />
      ) : null}
    </Svg>
  );
}

// LiveBatteryIcon — Precision vertical cell with continuous clipped SVG liquid fill (0–100%).

import React, { useId } from 'react';
import Svg, { Circle, ClipPath, Defs, G, Path, Rect } from 'react-native-svg';

interface LiveBatteryIconProps {
  size?: number;
  color: string;
  soc: number;
  status?: 'CHARGE' | 'DISCHARGE' | 'IDLE' | string;
}

export function LiveBatteryIcon({ size = 24, color, soc, status = 'IDLE' }: LiveBatteryIconProps) {
  const rawId = useId();
  const clipId = `live-batt-clip-${rawId.replace(/[^a-zA-Z0-9_-]/g, '')}`;

  const clamped = Math.max(0, Math.min(100, Number.isFinite(soc) ? soc : 0));
  const innerY = 6.5;
  const innerH = 13.4;
  const fillH = (clamped / 100) * innerH;
  const fillY = innerY + (innerH - fillH);

  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Defs>
        <ClipPath id={clipId}>
          <Rect x={7.3} y={innerY} width={9.4} height={innerH} rx={1.35} />
        </ClipPath>
      </Defs>

      {/* Positive terminal cap */}
      <Rect x={9.3} y={2.2} width={5.4} height={2.2} rx={0.9} fill={color} />

      {/* Outer battery cell housing */}
      <Rect
        x={5.6}
        y={4.7}
        width={12.8}
        height={17}
        rx={2.7}
        fill={color}
        fillOpacity={0.09}
        stroke={color}
        strokeWidth={1.85}
        strokeLinejoin="round"
      />

      {/* Continuous liquid fill */}
      <G clipPath={`url(#${clipId})`}>
        {clamped > 0 ? (
          <>
            <Rect
              x={7.3}
              y={fillY}
              width={9.4}
              height={fillH + 0.5}
              fill={color}
              fillOpacity={0.34}
            />
            {clamped < 98 ? (
              <Rect x={7.3} y={fillY} width={9.4} height={1.45} fill={color} fillOpacity={0.92} />
            ) : (
              <Rect x={7.3} y={innerY} width={9.4} height={innerH} fill={color} fillOpacity={0.4} />
            )}
          </>
        ) : null}
      </G>

      {status === 'CHARGE' ? (
        <Path
          d="M12.7 8.5L9.4 13.5H12L11.3 17.9L14.6 12.9H12L12.7 8.5Z"
          fill={color}
          stroke={color}
          strokeWidth={0.6}
          strokeLinejoin="round"
        />
      ) : status === 'DISCHARGE' ? (
        <Path
          d="M10 12.2L12 14.3L14 12.2"
          stroke={color}
          strokeWidth={1.8}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      ) : clamped <= 15 ? (
        <>
          <Path d="M12 9.4V13.4" stroke={color} strokeWidth={1.85} strokeLinecap="round" />
          <Circle cx={12} cy={16.1} r={1} fill={color} />
        </>
      ) : null}
    </Svg>
  );
}

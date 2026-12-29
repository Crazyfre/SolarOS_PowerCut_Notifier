// HorizonAura — SolarGuard's signature atmospheric top wash.
// A single soft radial SVG gradient spanning the top horizon that subtly
// reflects live energy state (sunlit gold, calm grid emerald, battery ochre,
// or critical crimson) while keeping everything below crisp and quiet.

import React from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Defs, RadialGradient, Rect, Stop } from 'react-native-svg';
import { useTheme } from '../../theme';

export type AuraTone = 'solar' | 'grid' | 'battery' | 'critical' | 'brand';

interface HorizonAuraProps {
  tone?: AuraTone;
  height?: number;
}

export const HorizonAura = React.memo(function HorizonAura({
  tone = 'solar',
  height = 260,
}: HorizonAuraProps) {
  const { colors, dark, name } = useTheme();

  const auraHex = (() => {
    switch (tone) {
      case 'solar': return colors.auraSolar;
      case 'grid': return colors.auraGrid;
      case 'battery': return colors.auraBattery;
      case 'critical': return colors.auraCritical;
      case 'brand':
      default: return colors.brand;
    }
  })();

  // Keep AMOLED restrained so true-black OLED savings remain intact,
  // while Daylight and Twilight glow gently like ambient sky light.
  const peakOpacity = name === 'amoled' ? 0.14 : dark ? 0.22 : 0.18;
  const midOpacity = name === 'amoled' ? 0.05 : dark ? 0.08 : 0.07;

  return (
    <View pointerEvents="none" style={[styles.wrap, { height }]}>
      <Svg width="100%" height="100%" viewBox="0 0 400 260" preserveAspectRatio="none">
        <Defs>
          <RadialGradient id="horizonGlow" cx="50%" cy="0%" rx="78%" ry="92%" fx="50%" fy="0%">
            <Stop offset="0%" stopColor={auraHex} stopOpacity={peakOpacity} />
            <Stop offset="52%" stopColor={auraHex} stopOpacity={midOpacity} />
            <Stop offset="100%" stopColor={auraHex} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Rect x="0" y="0" width="400" height="260" fill="url(#horizonGlow)" />
      </Svg>
    </View>
  );
});

const styles = StyleSheet.create({
  wrap: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    zIndex: 0,
  },
});

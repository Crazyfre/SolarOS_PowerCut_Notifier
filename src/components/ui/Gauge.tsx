// Gauge — precision UI-thread Reanimated battery reserve meter.
// Uses measured track width + UI-thread translateX/scaleX (zero JS-thread width
// interpolation) with subtle 25/50/75 calibration ticks and an optional gentle
// charging light sheen strictly while charging.

import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, DimensionValue, LayoutChangeEvent } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Line } from 'react-native-svg';
import { useTheme, Typography, Spacing } from '../../theme';

interface GaugeProps {
  /** 0–100 */
  value: number;
  /** tier color override; defaults to SoC tier mapping */
  color?: string;
  height?: number;
  width?: DimensionValue;
  /** show 25/50/75 tick marks */
  ticks?: boolean;
  /** gentle travelling sheen while battery is actively charging */
  charging?: boolean;
  testID?: string;
}

function socTier(soc: number, theme: ReturnType<typeof useTheme>['colors']) {
  if (soc > 50) return theme.success;
  if (soc > 20) return theme.warning;
  return theme.danger;
}

export function Gauge({
  value,
  color,
  height = 14,
  width = '100%',
  ticks = true,
  charging = false,
  testID,
}: GaugeProps) {
  const { colors, dark } = useTheme();
  const reducedMotion = useReducedMotion();
  const [trackWidth, setTrackWidth] = useState(0);

  const clamped = Math.max(0, Math.min(100, value));
  const tierColor = color ?? socTier(clamped, colors);

  const progress = useSharedValue(clamped / 100);
  const sheen = useSharedValue(-0.35);

  useEffect(() => {
    const target = clamped / 100;
    if (reducedMotion) {
      progress.value = target;
    } else {
      progress.value = withSpring(target, { damping: 20, stiffness: 140 });
    }
  }, [clamped, reducedMotion, progress]);

  useEffect(() => {
    cancelAnimation(sheen);
    if (!charging || reducedMotion) {
      sheen.value = -0.35;
      return;
    }
    sheen.value = -0.35;
    sheen.value = withRepeat(
      withTiming(1.35, { duration: 1900, easing: Easing.inOut(Easing.quad) }),
      -1,
      false,
    );
  }, [charging, reducedMotion, sheen]);

  const fillStyle = useAnimatedStyle(() => {
    const w = trackWidth > 0 ? trackWidth : 1;
    const p = Math.max(0, Math.min(1, progress.value));
    // Translate + scaleX anchored to left edge on the UI thread
    return {
      width: w,
      transform: [
        { translateX: -(w * (1 - p)) / 2 },
        { scaleX: p },
      ],
    };
  }, [trackWidth]);

  const sheenStyle = useAnimatedStyle(() => {
    const w = trackWidth > 0 ? trackWidth : 1;
    return {
      transform: [{ translateX: sheen.value * w }],
      opacity: charging ? 0.35 : 0,
    };
  }, [trackWidth, charging]);

  const handleLayout = (e: LayoutChangeEvent) => {
    const nextW = e.nativeEvent.layout.width;
    if (nextW > 0 && Math.abs(nextW - trackWidth) > 0.5) {
      setTrackWidth(nextW);
    }
  };

  return (
    <View style={{ width, height: height + 2 }} testID={testID}>
      <View
        onLayout={handleLayout}
        style={[
          styles.track,
          { height, borderRadius: height / 2, backgroundColor: colors.surface2 },
        ]}
      >
        <Animated.View
          style={[
            styles.fill,
            {
              height,
              borderRadius: height / 2,
              backgroundColor: tierColor,
            },
            fillStyle,
          ]}
        />
        {charging ? (
          <Animated.View
            pointerEvents="none"
            style={[
              styles.sheen,
              {
                height,
                borderRadius: height / 2,
                backgroundColor: '#FFFFFF',
              },
              sheenStyle,
            ]}
          />
        ) : null}
        {ticks ? (
          <Svg
            width="100%"
            height={height}
            viewBox={`0 0 100 ${height}`}
            preserveAspectRatio="none"
            style={StyleSheet.absoluteFill}
            pointerEvents="none"
          >
            {[25, 50, 75].map((t) => (
              <Line
                key={t}
                x1={t}
                y1={height * 0.22}
                x2={t}
                y2={height * 0.78}
                stroke={dark ? 'rgba(255,255,255,0.22)' : 'rgba(15,23,42,0.16)'}
                strokeWidth="0.9"
              />
            ))}
          </Svg>
        ) : null}
      </View>
    </View>
  );
}

export function GaugeReadout({
  primary,
  secondary,
}: {
  primary: string;
  secondary?: string;
}) {
  const { colors } = useTheme();
  return (
    <View style={styles.readoutRow}>
      <Text style={[styles.primary, { color: colors.textPrimary }]}>{primary}</Text>
      {secondary ? (
        <Text style={[styles.secondary, { color: colors.textSecondary }]}>{secondary}</Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    width: '100%',
    overflow: 'hidden',
    position: 'relative',
  },
  fill: {
    position: 'absolute',
    left: 0,
    top: 0,
  },
  sheen: {
    position: 'absolute',
    left: 0,
    top: 0,
    width: 48,
  },
  readoutRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: Spacing.sm,
  },
  primary: {
    fontFamily: Typography.fontFamily.displayBold,
    fontSize: Typography.fontSize['3xl'],
    fontVariant: ['tabular-nums'],
    letterSpacing: -0.6,
  },
  secondary: {
    fontFamily: Typography.fontFamily.monoMedium,
    fontSize: Typography.fontSize.sm,
    fontVariant: ['tabular-nums'],
  },
});

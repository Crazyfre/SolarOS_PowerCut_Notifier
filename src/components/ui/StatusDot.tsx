// StatusDot — universal live state indicator powered by Reanimated UI worklets.
// Modes: 'steady' (static state), 'breathing' (live cadence), 'flashing' (4 alarm cycles).

import React, { useEffect } from 'react';
import { StyleProp, ViewStyle } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { useTheme } from '../../theme';

interface StatusDotProps {
  color: string;
  mode?: 'steady' | 'breathing' | 'flashing';
  size?: number;
  style?: StyleProp<ViewStyle>;
}

function useThemeSafe() {
  try {
    return useTheme();
  } catch {
    return null;
  }
}

export function StatusDot({ color, mode = 'steady', size = 8, style }: StatusDotProps) {
  const theme = useThemeSafe();
  const reducedMotion = useReducedMotion();
  const breatheMs = theme?.motion.breatheDuration ?? 2200;

  const opacity = useSharedValue(1);
  const scale = useSharedValue(1);

  useEffect(() => {
    cancelAnimation(opacity);
    cancelAnimation(scale);

    if (mode === 'steady' || reducedMotion) {
      opacity.value = 1;
      scale.value = 1;
      return;
    }

    if (mode === 'breathing') {
      opacity.value = withRepeat(
        withSequence(
          withTiming(0.35, { duration: breatheMs / 2, easing: Easing.inOut(Easing.ease) }),
          withTiming(1, { duration: breatheMs / 2, easing: Easing.inOut(Easing.ease) }),
        ),
        -1,
        false,
      );
      scale.value = withRepeat(
        withSequence(
          withTiming(0.88, { duration: breatheMs / 2, easing: Easing.inOut(Easing.ease) }),
          withTiming(1.08, { duration: breatheMs / 2, easing: Easing.inOut(Easing.ease) }),
        ),
        -1,
        false,
      );
      return;
    }

    // flashing: 4 crisp alarm cycles then settles steady
    opacity.value = withRepeat(
      withSequence(
        withTiming(0.15, { duration: 150 }),
        withTiming(1, { duration: 150 }),
      ),
      4,
      false,
    );
  }, [mode, color, breatheMs, reducedMotion, opacity, scale]);

  const animStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ scale: scale.value }],
  }));

  return (
    <Animated.View
      style={[
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: color,
        },
        animStyle,
        style,
      ]}
    />
  );
}

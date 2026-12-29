// RadiusSlider — Pure Reanimated + Gesture Handler slider (zero extra native deps).
// Smooth 60-120fps drag with stepped haptics and live value callbacks.

import React, { useEffect, useState } from 'react';
import { LayoutChangeEvent, StyleSheet, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import { useTheme } from '../../theme';
import { haptics } from '../../utils/haptics';

interface RadiusSliderProps {
  min: number;
  max: number;
  step?: number;
  value: number;
  onChange: (value: number) => void;
  onCommit?: (value: number) => void;
}

const THUMB_SIZE = 24;

export function RadiusSlider({
  min,
  max,
  step = 25,
  value,
  onChange,
  onCommit,
}: RadiusSliderProps) {
  const { colors, shadows } = useTheme();
  const [trackW, setTrackW] = useState(0);

  const clamped = Math.max(min, Math.min(max, value));
  const fraction = max > min ? (clamped - min) / (max - min) : 0;

  const progress = useSharedValue(fraction);
  const startProgress = useSharedValue(fraction);
  const scale = useSharedValue(1);
  const lastStepRef = React.useRef(clamped);

  useEffect(() => {
    const target = max > min ? (Math.max(min, Math.min(max, value)) - min) / (max - min) : 0;
    progress.value = withSpring(target, { damping: 24, stiffness: 300 });
  }, [value, min, max, progress]);

  const emitStep = (nextVal: number, commit: boolean) => {
    if (nextVal !== lastStepRef.current) {
      lastStepRef.current = nextVal;
      haptics.selection();
      onChange(nextVal);
    } else if (commit) {
      onChange(nextVal);
    }
    if (commit && onCommit) onCommit(nextVal);
  };

  const pan = Gesture.Pan()
    .activeOffsetX([-4, 4])
    .onBegin(() => {
      startProgress.value = progress.value;
      scale.value = withSpring(1.16, { damping: 18, stiffness: 320 });
    })
    .onUpdate((e) => {
      if (trackW <= 0) return;
      const usable = Math.max(1, trackW - THUMB_SIZE);
      const nextP = Math.max(0, Math.min(1, startProgress.value + e.translationX / usable));
      progress.value = nextP;
      const raw = min + nextP * (max - min);
      const snapped = Math.round(raw / step) * step;
      const safe = Math.max(min, Math.min(max, snapped));
      runOnJS(emitStep)(safe, false);
    })
    .onEnd(() => {
      const raw = min + progress.value * (max - min);
      const snapped = Math.round(raw / step) * step;
      const safe = Math.max(min, Math.min(max, snapped));
      progress.value = withSpring((safe - min) / Math.max(1, max - min), { damping: 22, stiffness: 280 });
      runOnJS(emitStep)(safe, true);
    })
    .onFinalize(() => {
      scale.value = withSpring(1, { damping: 18, stiffness: 320 });
    });

  const tap = Gesture.Tap().onEnd((e) => {
    if (trackW <= 0) return;
    const usable = Math.max(1, trackW - THUMB_SIZE);
    const nextP = Math.max(0, Math.min(1, (e.x - THUMB_SIZE / 2) / usable));
    const raw = min + nextP * (max - min);
    const snapped = Math.round(raw / step) * step;
    const safe = Math.max(min, Math.min(max, snapped));
    progress.value = withSpring((safe - min) / Math.max(1, max - min), { damping: 22, stiffness: 280 });
    runOnJS(emitStep)(safe, true);
  });

  const composed = Gesture.Simultaneous(tap, pan);

  const usable = Math.max(1, trackW - THUMB_SIZE);

  const fillStyle = useAnimatedStyle(() => ({
    width: THUMB_SIZE / 2 + progress.value * usable,
  }), [usable]);

  const thumbStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: progress.value * usable },
      { scale: scale.value },
    ],
  }), [usable]);

  const handleLayout = (e: LayoutChangeEvent) => {
    const w = e.nativeEvent.layout.width;
    if (w > 0 && Math.abs(w - trackW) > 0.5) setTrackW(w);
  };

  return (
    <GestureDetector gesture={composed}>
      <View style={styles.hitArea} onLayout={handleLayout} accessibilityRole="adjustable">
        <View style={[styles.track, { backgroundColor: colors.surface2 }]}>
          <Animated.View
            style={[
              styles.fill,
              { backgroundColor: colors.brand },
              fillStyle,
            ]}
          />
        </View>
        {trackW > 0 ? (
          <Animated.View
            style={[
              styles.thumb,
              {
                backgroundColor: colors.surface1,
                borderColor: colors.brand,
              },
              shadows.card as object,
              thumbStyle,
            ]}
          />
        ) : null}
      </View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  hitArea: {
    height: 40,
    justifyContent: 'center',
    position: 'relative',
  },
  track: {
    height: 6,
    borderRadius: 3,
    overflow: 'hidden',
  },
  fill: {
    height: 6,
    borderRadius: 3,
  },
  thumb: {
    position: 'absolute',
    left: 0,
    width: THUMB_SIZE,
    height: THUMB_SIZE,
    borderRadius: THUMB_SIZE / 2,
    borderWidth: 2.5,
  },
});

// SegmentedControl — spring-sliding elevated thumb selector.
// Single-row mode renders a recessed surface2 tray with a smooth Reanimated
// sliding pill behind the active segment + subtle selection haptics.
// Wrapped mode (for long multi-option lists) renders crisp pill chips.

import React, { useEffect, useState } from 'react';
import { View, Text, Pressable, StyleSheet, LayoutChangeEvent } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import { useTheme, Typography, Spacing, BorderRadius } from '../../theme';
import { haptics } from '../../utils/haptics';

interface SegmentOption<T extends string | number> {
  value: T;
  label: string;
  icon?: React.ReactNode;
}

interface SegmentedControlProps<T extends string | number> {
  options: SegmentOption<T>[];
  value: T;
  onChange: (value: T) => void;
  /** Optional accent tint for the active segment (defaults to elevated surface1 pill) */
  activeTint?: string;
  testID?: string;
  /** Use wrapping two-column pills for long labels on narrow screens */
  wrap?: boolean;
}

const TRAY_PAD = 4;

export function SegmentedControl<T extends string | number>({
  options,
  value,
  onChange,
  activeTint,
  testID,
  wrap = false,
}: SegmentedControlProps<T>) {
  const { colors, shadows } = useTheme();
  const reducedMotion = useReducedMotion();
  const [trayWidth, setTrayWidth] = useState(0);

  const activeIndex = Math.max(0, options.findIndex((o) => o.value === value));
  const translateX = useSharedValue(0);

  const innerWidth = Math.max(0, trayWidth - TRAY_PAD * 2);
  const segWidth = options.length > 0 ? innerWidth / options.length : 0;

  useEffect(() => {
    if (wrap || segWidth <= 0) return;
    const target = activeIndex * segWidth;
    if (reducedMotion) {
      translateX.value = target;
    } else {
      translateX.value = withSpring(target, { damping: 22, stiffness: 280, mass: 0.85 });
    }
  }, [activeIndex, segWidth, wrap, reducedMotion, translateX]);

  const thumbStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: translateX.value }],
  }));

  const handleSelect = (next: T) => {
    if (next === value) return;
    haptics.selection();
    onChange(next);
  };

  if (wrap) {
    const tint = activeTint ?? colors.brand;
    return (
      <View style={styles.wrappedTrack} testID={testID}>
        {options.map((opt) => {
          const active = opt.value === value;
          return (
            <Pressable
              key={String(opt.value)}
              onPress={() => handleSelect(opt.value)}
              accessibilityRole="radio"
              accessibilityLabel={opt.label}
              accessibilityState={{ selected: active }}
              style={[
                styles.wrappedSegment,
                {
                  backgroundColor: active ? tint : colors.surface2,
                  borderColor: active ? tint : colors.border,
                },
              ]}
            >
              {opt.icon ? <View>{opt.icon}</View> : null}
              <Text
                style={[
                  styles.label,
                  { color: active ? colors.textInverse : colors.textSecondary },
                ]}
              >
                {opt.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    );
  }

  const handleLayout = (e: LayoutChangeEvent) => {
    const w = e.nativeEvent.layout.width;
    if (w > 0 && Math.abs(w - trayWidth) > 0.5) {
      setTrayWidth(w);
      const sw = (w - TRAY_PAD * 2) / Math.max(1, options.length);
      translateX.value = activeIndex * sw;
    }
  };

  const thumbBg = activeTint ?? colors.surface1;

  return (
    <View
      onLayout={handleLayout}
      style={[
        styles.tray,
        { backgroundColor: colors.surface2, borderColor: colors.border },
      ]}
      testID={testID}
    >
      {segWidth > 0 ? (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.thumb,
            {
              width: segWidth,
              backgroundColor: thumbBg,
              borderColor: activeTint ? activeTint : colors.border,
            },
            shadows.card as object,
            thumbStyle,
          ]}
        />
      ) : null}

      {options.map((opt) => {
        const active = opt.value === value;
        const labelColor = active
          ? activeTint
            ? colors.textInverse
            : colors.textPrimary
          : colors.textSecondary;

        return (
          <Pressable
            key={String(opt.value)}
            onPress={() => handleSelect(opt.value)}
            accessibilityRole="radio"
            accessibilityLabel={opt.label}
            accessibilityState={{ selected: active }}
            style={styles.segment}
          >
            {opt.icon ? <View>{opt.icon}</View> : null}
            <Text
              style={[
                styles.label,
                active && styles.labelActive,
                { color: labelColor },
              ]}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.8}
            >
              {opt.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  tray: {
    flexDirection: 'row',
    position: 'relative',
    padding: TRAY_PAD,
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    marginTop: Spacing.sm,
  },
  thumb: {
    position: 'absolute',
    top: TRAY_PAD,
    bottom: TRAY_PAD,
    left: TRAY_PAD,
    borderRadius: BorderRadius.md,
    borderWidth: 1,
  },
  segment: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    minHeight: 38,
    paddingHorizontal: Spacing.xs,
    zIndex: 1,
  },
  wrappedTrack: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.sm,
    marginTop: Spacing.sm,
  },
  wrappedSegment: {
    flex: 1,
    flexBasis: '45%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    minHeight: 42,
    borderRadius: BorderRadius.md,
    borderWidth: 1,
    paddingHorizontal: Spacing.sm,
    paddingVertical: Spacing.sm,
  },
  label: {
    flexShrink: 1,
    fontFamily: Typography.fontFamily.medium,
    fontSize: Typography.fontSize.sm,
    textAlign: 'center',
  },
  labelActive: {
    fontFamily: Typography.fontFamily.semiBold,
  },
});

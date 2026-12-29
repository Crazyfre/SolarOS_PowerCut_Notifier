// Button — tactile Reanimated spring button with haptic feedback.
// Variants: primary (solid Helios gold), secondary (recessed surface),
// ghost (clean bordered/transparent), danger (alarm red).

import React from 'react';
import {
  Pressable,
  Text,
  StyleSheet,
  View,
  ActivityIndicator,
  StyleProp,
  ViewStyle,
} from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import { useTheme, Typography, Spacing, BorderRadius } from '../../theme';
import { haptics } from '../../utils/haptics';

interface ButtonProps {
  label: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  icon?: React.ReactNode;
  loading?: boolean;
  /** Optional status label shown next to spinner when loading */
  loadingLabel?: string;
  disabled?: boolean;
  full?: boolean;
  size?: 'md' | 'sm';
  style?: StyleProp<ViewStyle>;
  testID?: string;
  accessibilityLabel?: string;
}

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

export function Button({
  label,
  onPress,
  variant = 'primary',
  icon,
  loading = false,
  loadingLabel,
  disabled = false,
  full = false,
  size = 'md',
  style,
  testID,
  accessibilityLabel,
}: ButtonProps) {
  const { colors, shadows } = useTheme();
  const reducedMotion = useReducedMotion();
  const scale = useSharedValue(1);

  const isSolid = variant === 'primary' || variant === 'danger';
  const fillColor =
    variant === 'primary' ? colors.brand : variant === 'danger' ? colors.danger : 'transparent';

  const bg: ViewStyle =
    variant === 'secondary'
      ? { backgroundColor: colors.surface2, borderColor: colors.border }
      : variant === 'ghost'
        ? { backgroundColor: 'transparent', borderColor: colors.borderStrong }
        : { backgroundColor: fillColor };

  const textColor = isSolid
    ? colors.textInverse
    : variant === 'ghost'
      ? colors.dangerText
      : colors.textPrimary;

  const animStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  const handlePressIn = () => {
    if (reducedMotion || disabled || loading) return;
    scale.value = withSpring(0.97, { damping: 18, stiffness: 360 });
  };

  const handlePressOut = () => {
    if (reducedMotion) return;
    scale.value = withSpring(1, { damping: 18, stiffness: 340 });
  };

  const handlePress = () => {
    if (variant === 'danger') haptics.warning();
    else haptics.light();
    onPress();
  };

  return (
    <AnimatedPressable
      onPress={handlePress}
      onPressIn={handlePressIn}
      onPressOut={handlePressOut}
      disabled={disabled || loading}
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityRole="button"
      testID={testID}
      style={[
        styles.base,
        size === 'sm' && styles.sm,
        full && styles.full,
        bg,
        isSolid && !disabled ? (shadows.card as object) : null,
        (variant === 'secondary' || variant === 'ghost') && styles.bordered,
        (disabled || loading) && { opacity: 0.55 },
        animStyle,
        style,
      ]}
    >
      {loading ? (
        <View style={styles.row}>
          <ActivityIndicator size="small" color={isSolid ? colors.textInverse : colors.brand} />
          {loadingLabel ? (
            <Text style={[styles.label, size === 'sm' && styles.labelSm, { color: textColor }]}>
              {loadingLabel}
            </Text>
          ) : null}
        </View>
      ) : (
        <View style={styles.row}>
          {icon}
          <Text
            style={[
              styles.label,
              size === 'sm' && styles.labelSm,
              { color: textColor },
            ]}
          >
            {label}
          </Text>
        </View>
      )}
    </AnimatedPressable>
  );
}

const styles = StyleSheet.create({
  base: {
    minHeight: 48,
    borderRadius: BorderRadius.lg,
    paddingHorizontal: Spacing.xl,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sm: {
    minHeight: 38,
    borderRadius: BorderRadius.md,
    paddingHorizontal: Spacing.base,
  },
  full: {
    alignSelf: 'stretch',
  },
  bordered: {
    borderWidth: 1,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  label: {
    fontFamily: Typography.fontFamily.semiBold,
    fontSize: Typography.fontSize.base,
    letterSpacing: -0.1,
  },
  labelSm: {
    fontSize: Typography.fontSize.sm,
  },
});

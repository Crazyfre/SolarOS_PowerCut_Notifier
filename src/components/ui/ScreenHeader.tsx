// ScreenHeader — clean architectural header for all screens.
// Supports transparent/borderless integration over HorizonAura, or hairline
// divider when scrolled/stacked. Fixes the missing borderBottomColor bug.

import React from 'react';
import { View, Text, StyleSheet, Pressable } from 'react-native';
import { SafeAreaView, Edge } from 'react-native-safe-area-context';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { useTheme, Typography, Spacing, PAGE_GUTTER } from '../../theme';
import { StatusDot } from './StatusDot';
import { haptics } from '../../utils/haptics';

interface ScreenHeaderProps {
  title: string;
  subtitle?: string;
  /** subtitle gets a soft breathing live dot */
  liveSubtitle?: boolean;
  /** omit bottom hairline & background fill so HorizonAura flows smoothly behind header */
  transparent?: boolean;
  left?: React.ReactNode;
  right?: React.ReactNode;
  children?: React.ReactNode;
}

export function ScreenHeader({
  title,
  subtitle,
  liveSubtitle = false,
  transparent = false,
  left,
  right,
}: ScreenHeaderProps) {
  const { colors } = useTheme();

  return (
    <SafeAreaView
      edges={['top', 'left', 'right'] as Edge[]}
      style={{ backgroundColor: transparent ? 'transparent' : colors.background }}
    >
      <View
        style={[
          styles.header,
          transparent
            ? styles.headerBorderless
            : { borderBottomWidth: 1, borderBottomColor: colors.divider },
        ]}
      >
        {left}
        <View style={styles.titleBlock}>
          <Text style={[styles.title, { color: colors.textPrimary }]} numberOfLines={1}>
            {title}
          </Text>
          {subtitle ? (
            <View style={styles.subRow}>
              {liveSubtitle ? (
                <StatusDot color={colors.success} mode="breathing" size={6} />
              ) : null}
              <Text style={[styles.subtitle, { color: colors.textSecondary }]} numberOfLines={1}>
                {subtitle}
              </Text>
            </View>
          ) : null}
        </View>
        {right}
      </View>
    </SafeAreaView>
  );
}

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

/** Standard 42px circular tactile header action */
export function HeaderAction({
  onPress,
  icon,
  accessibilityLabel,
  testID,
}: {
  onPress: () => void;
  icon: React.ReactNode;
  accessibilityLabel: string;
  testID?: string;
}) {
  const { colors, shadows } = useTheme();
  const scale = useSharedValue(1);

  const animStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  return (
    <AnimatedPressable
      onPress={() => {
        haptics.light();
        onPress();
      }}
      onPressIn={() => { scale.value = withSpring(0.92, { damping: 18, stiffness: 360 }); }}
      onPressOut={() => { scale.value = withSpring(1, { damping: 18, stiffness: 340 }); }}
      accessibilityLabel={accessibilityLabel}
      accessibilityRole="button"
      testID={testID}
      style={[
        styles.action,
        {
          borderColor: colors.border,
          backgroundColor: colors.surface1,
        },
        shadows.card as object,
        animStyle,
      ]}
    >
      {icon}
    </AnimatedPressable>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    paddingHorizontal: PAGE_GUTTER,
    paddingTop: Spacing.md,
    paddingBottom: Spacing.md,
  },
  headerBorderless: {
    borderBottomWidth: 0,
  },
  titleBlock: {
    flex: 1,
    minWidth: 0,
  },
  title: {
    fontFamily: Typography.fontFamily.displayBold,
    fontSize: Typography.fontSize['2xl'],
    letterSpacing: -0.6,
  },
  subRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 2,
  },
  subtitle: {
    flexShrink: 1,
    fontFamily: Typography.fontFamily.regular,
    fontSize: Typography.fontSize.xs,
  },
  action: {
    flexShrink: 0,
    width: 42,
    height: 42,
    borderRadius: 21,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});

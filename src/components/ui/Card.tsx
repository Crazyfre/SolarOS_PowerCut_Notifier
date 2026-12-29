// Card — elevated porcelain (Daylight) or luminous slate (Twilight) container.
// Variants break SaaS-card monotony:
//   default — standard grouped panel (radius 20)
//   stage   — sculpted hero instrument stage (radius 28, stronger lift)
//   subtle  — recessed surface2 container without shadow

import React from 'react';
import { View, StyleSheet, ViewStyle, StyleProp } from 'react-native';
import { useTheme, Spacing, BorderRadius } from '../../theme';

interface CardProps {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  variant?: 'default' | 'stage' | 'subtle';
  /** Reserved for energized states (LIVE outage cards, alarm banners) */
  glowColor?: string;
  testID?: string;
}

export function Card({ children, style, variant = 'default', glowColor, testID }: CardProps) {
  const { colors, shadows } = useTheme();

  const radius = variant === 'stage' ? BorderRadius.stage : BorderRadius.card;
  const bg = variant === 'subtle' ? colors.surface2 : colors.surface1;
  const shadow = glowColor
    ? shadows.glow(glowColor)
    : variant === 'stage'
      ? shadows.raised
      : variant === 'subtle'
        ? {}
        : shadows.card;

  const dynamic: ViewStyle = {
    backgroundColor: bg,
    borderColor: colors.border,
    borderRadius: radius,
    ...(shadow as ViewStyle),
  };

  return (
    <View style={[styles.card, variant === 'stage' && styles.stage, dynamic, style]} testID={testID}>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderWidth: 1,
    padding: Spacing.base,
    overflow: 'hidden',
  },
  stage: {
    padding: Spacing.lg,
  },
});

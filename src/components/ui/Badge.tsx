// Badge — compact pill for live & status markers.
// Crisp typography, subtle tinted fill, optional breathing StatusDot.

import React from 'react';
import { View, Text, StyleSheet, StyleProp, ViewStyle } from 'react-native';
import { useTheme, ThemeColors, Typography, Spacing, BorderRadius } from '../../theme';
import { StatusDot } from './StatusDot';

export type BadgeTone = 'neutral' | 'success' | 'warning' | 'danger' | 'info' | 'brand';

interface BadgeProps {
  label: string;
  tone?: BadgeTone;
  /** breathing dot rendered inside the pill */
  live?: boolean;
  style?: StyleProp<ViewStyle>;
}

function toneColors(colors: ThemeColors, tone: BadgeTone) {
  switch (tone) {
    case 'success': return { fill: colors.successFill, border: colors.successBorder, text: colors.successText, dot: colors.success };
    case 'warning': return { fill: colors.warningFill, border: colors.warningBorder, text: colors.warningText, dot: colors.warning };
    case 'danger': return { fill: colors.dangerFill, border: colors.dangerBorder, text: colors.dangerText, dot: colors.danger };
    case 'info': return { fill: colors.infoFill, border: colors.infoBorder, text: colors.infoText, dot: colors.info };
    case 'brand': return { fill: colors.brandFill, border: colors.brandBorder, text: colors.brandBright, dot: colors.brand };
    default: return { fill: colors.glassFill, border: colors.border, text: colors.textSecondary, dot: colors.textSecondary };
  }
}

export function Badge({ label, tone = 'neutral', live = false, style }: BadgeProps) {
  const { colors } = useTheme();
  const t = toneColors(colors, tone);

  return (
    <View
      style={[
        styles.badge,
        { backgroundColor: t.fill, borderColor: t.border },
        style,
      ]}
    >
      {live ? (
        <StatusDot color={t.dot} mode="breathing" size={6} />
      ) : null}
      <Text style={[styles.text, { color: t.text }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderRadius: BorderRadius.full,
    borderWidth: 1,
    paddingHorizontal: Spacing.sm + 2,
    paddingVertical: 4,
    alignSelf: 'flex-start',
  },
  text: {
    fontFamily: Typography.fontFamily.semiBold,
    fontSize: 11.5,
    letterSpacing: 0.1,
  },
});

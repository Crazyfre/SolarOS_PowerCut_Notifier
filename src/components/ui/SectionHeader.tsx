// SectionHeader — calm sentence-case section heading.
// Replaces tracked-out ALL-CAPS chrome with clean visual hierarchy and
// optional soft tinted duotone icon chips.

import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { useTheme, Typography, Spacing, BorderRadius } from '../../theme';

export type SectionIconTone = 'neutral' | 'brand' | 'success' | 'warning' | 'danger' | 'info';

interface SectionHeaderProps {
  title: string;
  icon?: React.ReactNode;
  iconTone?: SectionIconTone;
  /** trailing accessory (e.g. a Badge or link) */
  right?: React.ReactNode;
}

export function SectionHeader({ title, icon, iconTone = 'neutral', right }: SectionHeaderProps) {
  const { colors } = useTheme();

  const chipBg = (() => {
    switch (iconTone) {
      case 'brand': return colors.brandFill;
      case 'success': return colors.successFill;
      case 'warning': return colors.warningFill;
      case 'danger': return colors.dangerFill;
      case 'info': return colors.infoFill;
      default: return colors.glassFill;
    }
  })();

  return (
    <View style={styles.row}>
      {icon ? (
        <View style={[styles.iconChip, { backgroundColor: chipBg }]}>
          {icon}
        </View>
      ) : null}
      <Text style={[styles.label, { color: colors.textPrimary }]}>{title}</Text>
      {right ? <View style={styles.right}>{right}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    marginTop: Spacing.base,
    marginBottom: Spacing.sm + 2,
  },
  iconChip: {
    width: 28,
    height: 28,
    borderRadius: BorderRadius.sm + 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: {
    fontFamily: Typography.fontFamily.semiBold,
    fontSize: Typography.fontSize.base,
    letterSpacing: -0.2,
    flex: 1,
  },
  right: {},
});

// StatusCard — clean metric tile for Daylight & Twilight surfaces.
// Sentence-case captions, tinted icon chip, tabular live figures.

import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { useTheme, Typography, Spacing, BorderRadius } from '../theme';
import { StatusDot } from './ui/StatusDot';

export type StatusCardTone = 'success' | 'warning' | 'danger' | 'info' | 'brand' | 'discharge' | 'neutral';

interface StatusCardProps {
  title: string;
  value: string;
  subtitle?: string;
  tone?: StatusCardTone;
  live?: boolean;
  large?: boolean;
  numeric?: boolean;
  compact?: boolean;
  icon?: React.ReactNode;
  testID?: string;
}

function toneMeta(tone: StatusCardTone, c: ReturnType<typeof useTheme>['colors']) {
  switch (tone) {
    case 'success': return { dot: c.success, text: c.successText, fill: c.successFill };
    case 'warning': return { dot: c.warning, text: c.warningText, fill: c.warningFill };
    case 'danger': return { dot: c.danger, text: c.dangerText, fill: c.dangerFill };
    case 'info': return { dot: c.info, text: c.infoText, fill: c.infoFill };
    case 'brand': return { dot: c.brand, text: c.brandBright, fill: c.brandFill };
    case 'discharge': return { dot: c.discharge, text: c.dischargeText, fill: c.glassFill };
    default: return { dot: null, text: c.textPrimary, fill: c.glassFill };
  }
}

export function StatusCard({
  title,
  value,
  subtitle,
  tone = 'neutral',
  live = false,
  large = false,
  numeric = false,
  compact = false,
  icon,
  testID,
}: StatusCardProps) {
  const { colors, shadows } = useTheme();
  const meta = toneMeta(tone, colors);

  if (compact) {
    return (
      <View
        testID={testID}
        style={[
          styles.card,
          styles.cardCompact,
          { backgroundColor: colors.surface1, borderColor: colors.border },
          shadows.card as object,
        ]}
      >
        <View style={styles.compactHeader}>
          {icon ? <View style={[styles.iconChipSm, { backgroundColor: meta.fill }]}>{icon}</View> : null}
          {meta.dot ? (
            <StatusDot color={meta.dot} mode={live ? 'breathing' : 'steady'} size={6} />
          ) : null}
        </View>
        <Text
          style={[
            numeric ? styles.valueNumericCompact : styles.valueTextCompact,
            { color: meta.dot ? meta.text : colors.textPrimary },
          ]}
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.7}
        >
          {value}
        </Text>
        <Text style={[styles.compactTitle, { color: colors.textSecondary }]} numberOfLines={1}>
          {title}
        </Text>
        {subtitle ? (
          <Text style={[styles.compactSubtitle, { color: colors.textDisabled }]} numberOfLines={1}>
            {subtitle}
          </Text>
        ) : null}
      </View>
    );
  }

  return (
    <View
      testID={testID}
      style={[
        styles.card,
        { backgroundColor: colors.surface1, borderColor: colors.border },
        shadows.card as object,
      ]}
    >
      <View style={styles.header}>
        {icon ? <View style={[styles.iconChip, { backgroundColor: meta.fill }]}>{icon}</View> : null}
        <Text style={[styles.title, { color: colors.textSecondary }]} numberOfLines={1}>
          {title}
        </Text>
        {meta.dot ? (
          <StatusDot color={meta.dot} mode={live ? 'breathing' : 'steady'} size={7} />
        ) : null}
      </View>
      <Text
        style={[
          large ? styles.valueLarge : numeric ? styles.valueNumeric : styles.valueText,
          { color: colors.textPrimary },
        ]}
        numberOfLines={1}
        adjustsFontSizeToFit={large}
      >
        {value}
      </Text>
      {subtitle ? (
        <Text style={[styles.subtitle, { color: colors.textSecondary }]} numberOfLines={2}>
          {subtitle}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: BorderRadius.card,
    borderWidth: 1,
    padding: Spacing.base,
    overflow: 'hidden',
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    marginBottom: Spacing.md,
  },
  iconChip: {
    width: 30,
    height: 30,
    borderRadius: BorderRadius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconChipSm: {
    width: 26,
    height: 26,
    borderRadius: BorderRadius.sm + 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontFamily: Typography.fontFamily.medium,
    fontSize: Typography.fontSize.sm,
    flex: 1,
  },
  valueLarge: {
    fontFamily: Typography.fontFamily.displayBold,
    fontSize: Typography.fontSize['2xl'],
    letterSpacing: -0.5,
  },
  valueText: {
    fontFamily: Typography.fontFamily.displayBold,
    fontSize: Typography.fontSize.xl,
    letterSpacing: -0.3,
  },
  valueNumeric: {
    fontFamily: Typography.fontFamily.displayBold,
    fontSize: Typography.fontSize.xl,
    fontVariant: ['tabular-nums'],
    letterSpacing: -0.4,
  },
  cardCompact: {
    padding: Spacing.md,
    alignSelf: 'stretch',
  },
  compactHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: Spacing.sm,
    minHeight: 26,
  },
  compactTitle: {
    fontFamily: Typography.fontFamily.medium,
    fontSize: Typography.fontSize.xs,
    marginTop: 4,
  },
  compactSubtitle: {
    fontFamily: Typography.fontFamily.regular,
    fontSize: 11,
    marginTop: 1,
  },
  valueTextCompact: {
    fontFamily: Typography.fontFamily.semiBold,
    fontSize: Typography.fontSize.base,
    letterSpacing: -0.2,
  },
  valueNumericCompact: {
    fontFamily: Typography.fontFamily.monoMedium,
    fontSize: Typography.fontSize.base,
    fontVariant: ['tabular-nums'],
    letterSpacing: -0.2,
  },
  subtitle: {
    fontFamily: Typography.fontFamily.regular,
    fontSize: Typography.fontSize.xs,
    marginTop: 4,
    lineHeight: 17,
  },
});

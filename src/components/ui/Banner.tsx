// Banner — adaptive single-slot status strip / command banner.
// When `variant === 'connected'` and no metrics/actions are attached, renders
// as a whisper-quiet compact pill strip so the hero Power Flow stays prominent.
// During battery/critical/error states, smoothly expands into a high-clarity
// command banner with Reanimated flash & metrics.

import React, { useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  ViewStyle,
} from 'react-native';
import Animated, {
  cancelAnimation,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { useTheme, ThemeColors, Typography, Spacing, BorderRadius } from '../../theme';
import { StatusDot } from './StatusDot';
import { Button } from './Button';

export type BannerVariant =
  | 'connected'
  | 'battery'
  | 'critical'
  | 'error'
  | 'info';

export interface BannerAction {
  label: string;
  onPress: () => void;
}

interface BannerProps {
  variant: BannerVariant;
  title: string;
  subtitle?: string;
  /** Optional concise trailing pill text used in compact connected strip */
  trailing?: string;
  metrics?: { label: string; value: React.ReactNode }[];
  actions?: BannerAction[];
  onPress?: () => void;
  infoTone?: 'info' | 'brand';
  testID?: string;
}

function variantColors(
  colors: ThemeColors,
  variant: BannerVariant,
  infoTone: 'info' | 'brand',
) {
  switch (variant) {
    case 'connected':
      return { fill: colors.successFill, border: colors.successBorder, tone: colors.success, toneText: colors.successText };
    case 'battery':
      return { fill: colors.warningFill, border: colors.warningBorder, tone: colors.warning, toneText: colors.warningText };
    case 'critical':
      return { fill: colors.dangerFill, border: colors.dangerBorder, tone: colors.danger, toneText: colors.dangerText };
    case 'error':
      return { fill: colors.dangerFill, border: colors.dangerBorder, tone: colors.danger, toneText: colors.dangerText };
    case 'info':
      return infoTone === 'brand'
        ? { fill: colors.brandFill, border: colors.brandBorder, tone: colors.brand, toneText: colors.brandBright }
        : { fill: colors.infoFill, border: colors.infoBorder, tone: colors.info, toneText: colors.infoText };
  }
}

export const Banner = React.memo(function Banner({
  variant,
  title,
  subtitle,
  trailing,
  metrics,
  actions,
  onPress,
  infoTone = 'info',
  testID,
}: BannerProps) {
  const { colors, shadows } = useTheme();
  const reducedMotion = useReducedMotion();
  const v = variantColors(colors, variant, infoTone);

  const flash = useSharedValue(0);

  useEffect(() => {
    cancelAnimation(flash);
    if (variant !== 'critical' || reducedMotion) {
      flash.value = 0;
      return;
    }
    flash.value = withRepeat(
      withSequence(
        withTiming(0.22, { duration: 160 }),
        withTiming(0, { duration: 160 }),
      ),
      4,
      false,
    );
  }, [variant, reducedMotion, flash]);

  const flashStyle = useAnimatedStyle(() => ({
    opacity: flash.value,
  }));

  const isCompactConnected =
    variant === 'connected' && (!metrics || metrics.length === 0) && (!actions || actions.length === 0);

  if (isCompactConnected) {
    return (
      <View
        testID={testID}
        accessibilityLabel={`${title}${subtitle ? `. ${subtitle}` : ''}`}
        style={[
          styles.compactStrip,
          { backgroundColor: v.fill, borderColor: v.border },
        ]}
      >
        <View style={styles.compactLeft}>
          <StatusDot color={v.tone} mode="breathing" size={8} />
          <Text style={[styles.compactTitle, { color: colors.textPrimary }]} numberOfLines={1}>
            {title}
          </Text>
        </View>
        {trailing || subtitle ? (
          <Text style={[styles.compactTrailing, { color: v.toneText }]} numberOfLines={1}>
            {trailing ?? subtitle}
          </Text>
        ) : null}
      </View>
    );
  }

  const isAlarm = variant === 'critical';
  const dotMode = variant === 'critical' ? 'flashing' : variant === 'connected' ? 'breathing' : 'steady';

  const containerStyle: ViewStyle = {
    backgroundColor: v.fill,
    borderColor: v.border,
    ...(isAlarm ? (shadows.glow(v.tone) as ViewStyle) : null),
  };

  const inner = (
    <>
      {isAlarm ? (
        <Animated.View
          pointerEvents="none"
          style={[StyleSheet.absoluteFill, { backgroundColor: v.tone }, flashStyle]}
        />
      ) : null}
      <View style={styles.topRow}>
        <StatusDot color={v.tone} mode={dotMode} size={10} />
        <Text style={[styles.title, { color: colors.textPrimary }]}>{title}</Text>
      </View>
      {subtitle ? (
        <Text style={[styles.subtitle, { color: colors.textSecondary }]}>{subtitle}</Text>
      ) : null}
      {metrics && metrics.length > 0 ? (
        <View style={[styles.metrics, { borderColor: colors.divider }]}>
          {metrics.map((m) => (
            <View key={m.label} style={styles.metric}>
              <Text style={[styles.metricLabel, { color: colors.textSecondary }]}>{m.label}</Text>
              <Text style={[styles.metricValue, { color: colors.textPrimary }]}>{m.value}</Text>
            </View>
          ))}
        </View>
      ) : null}
      {actions && actions.length > 0 ? (
        <View style={styles.actions}>
          {actions.map((a, i) => (
            <Button
              key={a.label}
              label={a.label}
              onPress={a.onPress}
              variant={i === 0 ? (variant === 'critical' ? 'danger' : 'primary') : 'secondary'}
              size="sm"
            />
          ))}
        </View>
      ) : null}
    </>
  );

  if (onPress) {
    return (
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={`${title}${subtitle ? `. ${subtitle}` : ''}`}
        testID={testID}
        style={({ pressed }) => [
          styles.banner,
          containerStyle,
          pressed && { opacity: 0.9 },
        ]}
      >
        {inner}
      </Pressable>
    );
  }

  return (
    <View
      accessibilityLabel={`${title}${subtitle ? `. ${subtitle}` : ''}`}
      testID={testID}
      style={[styles.banner, containerStyle]}
    >
      {inner}
    </View>
  );
});

const styles = StyleSheet.create({
  compactStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
    borderRadius: BorderRadius.full,
    borderWidth: 1,
    paddingHorizontal: Spacing.base,
    paddingVertical: Spacing.sm + 2,
  },
  compactLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    flexShrink: 1,
  },
  compactTitle: {
    fontFamily: Typography.fontFamily.semiBold,
    fontSize: Typography.fontSize.sm,
  },
  compactTrailing: {
    fontFamily: Typography.fontFamily.monoMedium,
    fontSize: Typography.fontSize.xs,
    fontVariant: ['tabular-nums'],
  },
  banner: {
    borderRadius: BorderRadius.card,
    borderWidth: 1,
    padding: Spacing.base,
    overflow: 'hidden',
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  title: {
    fontFamily: Typography.fontFamily.displayBold,
    fontSize: Typography.fontSize.lg,
    letterSpacing: -0.2,
  },
  subtitle: {
    fontFamily: Typography.fontFamily.regular,
    fontSize: Typography.fontSize.sm,
    marginTop: Spacing.xs,
    lineHeight: 19,
  },
  metrics: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    borderTopWidth: 1,
    marginTop: Spacing.md,
    paddingTop: Spacing.md,
    gap: Spacing.xl,
  },
  metric: {
    minWidth: 76,
  },
  metricLabel: {
    fontFamily: Typography.fontFamily.medium,
    fontSize: Typography.fontSize.xs,
  },
  metricValue: {
    fontFamily: Typography.fontFamily.monoMedium,
    fontSize: Typography.fontSize.base,
    fontVariant: ['tabular-nums'],
    marginTop: 2,
  },
  actions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.sm,
    marginTop: Spacing.md,
  },
});

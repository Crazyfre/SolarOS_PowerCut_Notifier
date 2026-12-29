// AnalyticsScreen — "Energy" insights page.
// Features:
//   - Hero monthly savings card with RupeeSparkIcon & visual KSEB 250-unit cliff safety meter
//   - Compact Export PDF pill right in the header
//   - Spring-sliding SegmentedControl (Today | Month | Lifetime) replacing 3 accordions
//   - Solar vs. Grid self-sufficiency balance bar computed from real telemetry
//   - Clean 2×3 sentence-case metric tiles with bespoke solar icons

import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme, Typography, Spacing, PAGE_GUTTER, BorderRadius } from '../theme';
import { useApp } from '../context/AppContext';
import { TabSwipeRegion } from '../components/TabSwipeRegion';
import {
  Badge,
  Card,
  Gauge,
  HorizonAura,
  ScreenHeader,
  SegmentedControl,
} from '../components/ui';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Download,
} from '../components/icons';
import {
  HomeLoadIcon,
  LiveBatteryIcon,
  PvArrayIcon,
  RupeeSparkIcon,
} from '../components/icons/solar';
import { ReportGenerator } from '../services/reportGenerator';
import { FinancialEngine } from '../services/financialEngine';
import { haptics } from '../utils/haptics';

type PeriodKey = 'today' | 'month' | 'lifetime';

interface MetricTileProps {
  title: string;
  value?: number;
  icon: React.ReactNode;
  chipBg: string;
  valueColor: string;
}

function MetricTile({ title, value, icon, chipBg, valueColor }: MetricTileProps) {
  const { colors, shadows } = useTheme();
  const formatted = value == null || !Number.isFinite(value) ? '0.0' : value.toFixed(1);

  return (
    <View
      style={[
        styles.metricCard,
        { backgroundColor: colors.surface1, borderColor: colors.border },
        shadows.card as object,
      ]}
    >
      <View style={styles.metricHead}>
        <View style={[styles.metricChip, { backgroundColor: chipBg }]}>{icon}</View>
        <Text style={[styles.metricTitle, { color: colors.textSecondary }]} numberOfLines={1}>
          {title}
        </Text>
      </View>
      <View style={styles.metricValueRow}>
        <Text style={[styles.metricValue, { color: valueColor }]} numberOfLines={1} adjustsFontSizeToFit>
          {formatted}
        </Text>
        <Text style={[styles.metricUnit, { color: colors.textSecondary }]}>kWh</Text>
      </View>
    </View>
  );
}

function formatCompactRupees(value: number): string {
  if (!Number.isFinite(value)) return '₹0';
  if (Math.abs(value) >= 10000) return `₹${(value / 1000).toFixed(1)}k`;
  return `₹${Math.round(value).toLocaleString('en-IN')}`;
}

export function AnalyticsScreen() {
  const { settings, telemetry } = useApp();
  const { colors, shadows } = useTheme();
  const insets = useSafeAreaInsets();
  const [period, setPeriod] = useState<PeriodKey>('today');
  const [isGenerating, setIsGenerating] = useState(false);

  const savings = useMemo(() => {
    if (!telemetry) return null;
    return FinancialEngine.computeSavings(
      telemetry,
      settings?.tariff ?? FinancialEngine.DEFAULT_TARIFF,
    );
  }, [telemetry, settings?.tariff]);

  const handleDownloadReport = async () => {
    if (isGenerating || !telemetry) return;
    haptics.light();
    setIsGenerating(true);
    try {
      const stationName = settings?.activeStationId
        ? `Station ${settings.activeStationId}`
        : 'SolarGuard Plant';
      await ReportGenerator.generateAndShareMonthlyReport(telemetry, settings, stationName);
      haptics.success();
    } catch (err: any) {
      Alert.alert('Export failed', err?.message || 'Unable to generate the monthly report.');
    } finally {
      setIsGenerating(false);
    }
  };

  const periodData = useMemo(() => {
    if (period === 'month') {
      return {
        solar: telemetry?.generationMonth ?? 0,
        load: telemetry?.useMonth ?? 0,
        exported: telemetry?.gridMonth ?? 0,
        imported: telemetry?.buyMonth ?? 0,
        charged: telemetry?.chargeMonth ?? 0,
        discharged: telemetry?.dischargeMonth ?? 0,
      };
    }
    if (period === 'lifetime') {
      return {
        solar: telemetry?.generationTotal ?? 0,
        load: telemetry?.useTotal ?? 0,
        exported: telemetry?.gridTotal ?? 0,
        imported: telemetry?.buyTotal ?? 0,
        charged: telemetry?.chargeTotal ?? 0,
        discharged: telemetry?.dischargeTotal ?? 0,
      };
    }
    return {
      solar: telemetry?.generationValue ?? 0,
      load: telemetry?.useValue ?? 0,
      exported: telemetry?.gridValue ?? 0,
      imported: telemetry?.buyValue ?? 0,
      charged: telemetry?.chargeValue ?? 0,
      discharged: telemetry?.dischargeValue ?? 0,
    };
  }, [period, telemetry]);

  // Self-sufficiency ratio: how much of total energy use was covered without grid import
  const totalDemand = Math.max(periodData.load, 0);
  const gridImportClamped = Math.min(Math.max(periodData.imported, 0), totalDemand);
  const selfPoweredShare = totalDemand > 0 ? Math.max(0, Math.min(100, ((totalDemand - gridImportClamped) / totalDemand) * 100)) : 0;
  const gridShare = totalDemand > 0 ? Math.max(0, 100 - selfPoweredShare) : 0;

  // KSEB cliff safety bar (250 * monthlyCycleFactor)
  const cliffLimit = 250 * (settings?.tariff?.monthlyCycleFactor ?? 1);
  const cliffRemaining = savings?.cliff.distanceToCliff ?? 0;
  const cliffUsed = Math.max(0, Math.min(cliffLimit, cliffLimit - cliffRemaining));
  const cliffPercent = cliffLimit > 0 ? (cliffUsed / cliffLimit) * 100 : 0;

  const tiles: MetricTileProps[] = [
    {
      title: 'Solar generated',
      value: periodData.solar,
      chipBg: colors.brandFill,
      valueColor: colors.textPrimary,
      icon: <PvArrayIcon size={17} color={colors.brand} active={periodData.solar > 0} />,
    },
    {
      title: 'Home consumed',
      value: periodData.load,
      chipBg: colors.surface2,
      valueColor: colors.textPrimary,
      icon: <HomeLoadIcon size={17} color={colors.textPrimary} active={periodData.load > 0} windowColor={colors.brand} />,
    },
    {
      title: 'Grid exported',
      value: periodData.exported,
      chipBg: colors.successFill,
      valueColor: colors.successText,
      icon: <ArrowUpRight size={17} color={colors.success} strokeWidth={2} />,
    },
    {
      title: 'Grid imported',
      value: periodData.imported,
      chipBg: colors.dangerFill,
      valueColor: colors.dangerText,
      icon: <ArrowDownLeft size={17} color={colors.danger} strokeWidth={2} />,
    },
    {
      title: 'Battery charged',
      value: periodData.charged,
      chipBg: colors.infoFill,
      valueColor: colors.chargeText,
      icon: <LiveBatteryIcon size={17} color={colors.charge} soc={80} status="CHARGE" />,
    },
    {
      title: 'Battery used',
      value: periodData.discharged,
      chipBg: colors.glassFill,
      valueColor: colors.dischargeText,
      icon: <LiveBatteryIcon size={17} color={colors.discharge} soc={42} status="DISCHARGE" />,
    },
  ];

  return (
    <View style={[styles.root, { backgroundColor: colors.background }]}>
      <HorizonAura tone="grid" height={250} />

      <ScreenHeader
        transparent
        title="Energy"
        subtitle="Generation, usage & KSEB savings"
        right={
          <Pressable
            onPress={handleDownloadReport}
            disabled={isGenerating || !telemetry}
            accessibilityRole="button"
            accessibilityLabel="Export monthly PDF report"
            style={({ pressed }) => [
              styles.exportPill,
              {
                backgroundColor: colors.surface1,
                borderColor: colors.border,
                opacity: isGenerating || !telemetry ? 0.5 : pressed ? 0.8 : 1,
              },
              shadows.card as object,
            ]}
          >
            {isGenerating ? (
              <ActivityIndicator size="small" color={colors.brand} />
            ) : (
              <>
                <Download size={14} color={colors.textPrimary} strokeWidth={2} />
                <Text style={[styles.exportPillText, { color: colors.textPrimary }]}>Report</Text>
              </>
            )}
          </Pressable>
        }
      />

      <TabSwipeRegion>
        <ScrollView
          contentContainerStyle={[
            styles.scroll,
            {
              paddingLeft: PAGE_GUTTER + insets.left,
              paddingRight: PAGE_GUTTER + insets.right,
              paddingBottom: 108 + insets.bottom,
            },
          ]}
          showsVerticalScrollIndicator={false}
        >
          {savings ? (
            <Card variant="stage" style={styles.savingsCard}>
              <View style={styles.savingsHead}>
                <View style={[styles.savingsIconWrap, { backgroundColor: colors.successFill }]}>
                  <RupeeSparkIcon size={22} color={colors.success} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.savingsTitle, { color: colors.textPrimary }]}>
                    Monthly savings
                  </Text>
                  <Text style={[styles.savingsHint, { color: colors.textSecondary }]}>
                    {savings.today.estimatedAtRate
                      ? `Estimated at ₹${savings.today.estimatedAtRate.toFixed(2)}/unit`
                      : 'KSEB slab-aware estimate'}
                  </Text>
                </View>
              </View>

              <Text style={[styles.savingsHero, { color: colors.textPrimary }]}>
                {formatCompactRupees(savings.monthly.savings)}
              </Text>

              <View style={styles.savingsSubRow}>
                <View style={[styles.savingsChip, { backgroundColor: colors.surface2 }]}>
                  <Text style={[styles.savingsChipLabel, { color: colors.textSecondary }]}>Today</Text>
                  <Text style={[styles.savingsChipValue, { color: colors.textPrimary }]}>
                    {formatCompactRupees(savings.today.savings)}
                  </Text>
                </View>
                <View style={[styles.savingsChip, { backgroundColor: colors.surface2 }]}>
                  <Text style={[styles.savingsChipLabel, { color: colors.textSecondary }]}>Lifetime</Text>
                  <Text style={[styles.savingsChipValue, { color: colors.textPrimary }]}>
                    {formatCompactRupees(savings.lifetime.savings)}
                  </Text>
                </View>
              </View>

              {savings.cliff.keptUnderCliff && savings.cliff.distanceToCliff >= 0 ? (
                <View style={[styles.cliffBox, { borderTopColor: colors.divider }]}>
                  <View style={styles.cliffHead}>
                    <Text style={[styles.cliffTitle, { color: colors.textPrimary }]}>
                      {cliffLimit}-unit slab cliff safety
                    </Text>
                    <Badge label={`${cliffRemaining} units left`} tone="success" />
                  </View>
                  <Gauge
                    value={cliffPercent}
                    color={cliffPercent > 82 ? colors.warning : colors.success}
                    height={10}
                    ticks={false}
                  />
                  <Text style={[styles.cliffNote, { color: colors.successText }]}>
                    Staying under the cliff avoids roughly ₹{Math.round(savings.cliff.jump)} in extra charges.
                  </Text>
                </View>
              ) : null}

              {savings.bankedSurplusUnits > 0 ? (
                <Text style={[styles.bankedNote, { color: colors.textSecondary }]}>
                  {savings.bankedSurplusUnits} banked units settle March 31 at about ₹
                  {(savings.bankedSurplusValue / Math.max(savings.bankedSurplusUnits, 0.01)).toFixed(2)}/unit.
                </Text>
              ) : null}
            </Card>
          ) : null}

          {telemetry ? (
            <>
              <SegmentedControl<PeriodKey>
                options={[
                  { value: 'today', label: 'Today' },
                  { value: 'month', label: 'Month' },
                  { value: 'lifetime', label: 'Lifetime' },
                ]}
                value={period}
                onChange={setPeriod}
              />

              {/* Solar vs Grid Self-Sufficiency Balance Bar */}
              <Card style={styles.balanceCard}>
                <View style={styles.balanceHead}>
                  <Text style={[styles.balanceTitle, { color: colors.textPrimary }]}>
                    Self-powered mix
                  </Text>
                  <Text style={[styles.balancePct, { color: colors.brandBright }]}>
                    {totalDemand > 0 ? `${Math.round(selfPoweredShare)}% solar` : '—'}
                  </Text>
                </View>

                <View style={[styles.balanceTrack, { backgroundColor: colors.surface2 }]}>
                  {totalDemand > 0 ? (
                    <>
                      <View
                        style={{
                          flex: Math.max(0.01, selfPoweredShare),
                          backgroundColor: colors.brand,
                          borderRadius: BorderRadius.full,
                        }}
                      />
                      {gridShare > 0.5 ? (
                        <View
                          style={{
                            flex: gridShare,
                            backgroundColor: colors.danger,
                            opacity: 0.75,
                            borderRadius: BorderRadius.full,
                            marginLeft: 3,
                          }}
                        />
                      ) : null}
                    </>
                  ) : null}
                </View>

                <View style={styles.balanceLegend}>
                  <View style={styles.legendItem}>
                    <View style={[styles.legendDot, { backgroundColor: colors.brand }]} />
                    <Text style={[styles.legendText, { color: colors.textSecondary }]}>
                      Solar & battery {totalDemand > 0 ? `${Math.round(selfPoweredShare)}%` : '0%'}
                    </Text>
                  </View>
                  <View style={styles.legendItem}>
                    <View style={[styles.legendDot, { backgroundColor: colors.danger, opacity: 0.75 }]} />
                    <Text style={[styles.legendText, { color: colors.textSecondary }]}>
                      Grid import {totalDemand > 0 ? `${Math.round(gridShare)}%` : '0%'}
                    </Text>
                  </View>
                </View>
              </Card>

              <Animated.View key={period} entering={FadeIn.duration(180)} style={styles.metricRows}>
                {[0, 2, 4].map((start) => (
                  <View key={start} style={styles.metricRow}>
                    <MetricTile {...tiles[start]} />
                    <MetricTile {...tiles[start + 1]} />
                  </View>
                ))}
              </Animated.View>
            </>
          ) : (
            <View style={styles.emptyState}>
              <ActivityIndicator color={colors.brand} size="large" />
              <Text style={[styles.emptyText, { color: colors.textSecondary }]}>
                Waiting for telemetry data…
              </Text>
            </View>
          )}
        </ScrollView>
      </TabSwipeRegion>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  scroll: {
    paddingTop: Spacing.xs,
    width: '100%',
    maxWidth: 640,
    alignSelf: 'center',
  },
  exportPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderRadius: BorderRadius.full,
    borderWidth: 1,
    paddingHorizontal: Spacing.md,
    height: 38,
  },
  exportPillText: {
    fontFamily: Typography.fontFamily.semiBold,
    fontSize: 12.5,
  },
  savingsCard: {
    marginBottom: Spacing.sm,
  },
  savingsHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
  },
  savingsIconWrap: {
    width: 42,
    height: 42,
    borderRadius: BorderRadius.lg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  savingsTitle: {
    fontFamily: Typography.fontFamily.semiBold,
    fontSize: Typography.fontSize.base,
  },
  savingsHint: {
    fontFamily: Typography.fontFamily.regular,
    fontSize: Typography.fontSize.xs,
    marginTop: 1,
  },
  savingsHero: {
    fontFamily: Typography.fontFamily.displayBold,
    fontSize: Typography.fontSize['4xl'] + 4,
    letterSpacing: -1.4,
    fontVariant: ['tabular-nums'],
    marginTop: Spacing.base,
  },
  savingsSubRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
    marginTop: Spacing.md,
  },
  savingsChip: {
    flex: 1,
    borderRadius: BorderRadius.md,
    paddingVertical: Spacing.sm + 2,
    paddingHorizontal: Spacing.md,
  },
  savingsChipLabel: {
    fontFamily: Typography.fontFamily.regular,
    fontSize: 11.5,
  },
  savingsChipValue: {
    fontFamily: Typography.fontFamily.monoMedium,
    fontSize: Typography.fontSize.base,
    fontVariant: ['tabular-nums'],
    marginTop: 2,
  },
  cliffBox: {
    marginTop: Spacing.base,
    paddingTop: Spacing.base,
    borderTopWidth: 1,
    gap: Spacing.sm,
  },
  cliffHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
  cliffTitle: {
    fontFamily: Typography.fontFamily.medium,
    fontSize: Typography.fontSize.xs,
  },
  cliffNote: {
    fontFamily: Typography.fontFamily.regular,
    fontSize: 11.5,
    lineHeight: 16,
  },
  bankedNote: {
    fontFamily: Typography.fontFamily.regular,
    fontSize: 11.5,
    lineHeight: 16,
    marginTop: Spacing.sm,
  },
  balanceCard: {
    marginTop: Spacing.md,
    marginBottom: Spacing.md,
  },
  balanceHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: Spacing.sm + 2,
  },
  balanceTitle: {
    fontFamily: Typography.fontFamily.semiBold,
    fontSize: Typography.fontSize.sm,
  },
  balancePct: {
    fontFamily: Typography.fontFamily.monoMedium,
    fontSize: Typography.fontSize.xs,
    fontVariant: ['tabular-nums'],
  },
  balanceTrack: {
    height: 10,
    borderRadius: BorderRadius.full,
    flexDirection: 'row',
    overflow: 'hidden',
  },
  balanceLegend: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: Spacing.sm + 2,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  legendDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  legendText: {
    fontFamily: Typography.fontFamily.regular,
    fontSize: 11.5,
  },
  metricRows: {
    gap: Spacing.sm + 2,
  },
  metricRow: {
    flexDirection: 'row',
    gap: Spacing.sm + 2,
  },
  metricCard: {
    flex: 1,
    borderRadius: BorderRadius.card,
    borderWidth: 1,
    padding: Spacing.md + 2,
  },
  metricHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    marginBottom: Spacing.md,
  },
  metricChip: {
    width: 30,
    height: 30,
    borderRadius: BorderRadius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  metricTitle: {
    fontFamily: Typography.fontFamily.medium,
    fontSize: Typography.fontSize.xs,
    flex: 1,
  },
  metricValueRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 4,
  },
  metricValue: {
    fontFamily: Typography.fontFamily.displayBold,
    fontSize: Typography.fontSize.xl,
    fontVariant: ['tabular-nums'],
    letterSpacing: -0.4,
  },
  metricUnit: {
    fontFamily: Typography.fontFamily.regular,
    fontSize: Typography.fontSize.xs,
  },
  emptyState: {
    alignItems: 'center',
    paddingVertical: Spacing['4xl'],
    gap: Spacing.base,
  },
  emptyText: {
    fontFamily: Typography.fontFamily.regular,
    fontSize: Typography.fontSize.sm,
  },
});

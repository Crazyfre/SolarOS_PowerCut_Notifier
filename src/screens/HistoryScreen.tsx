// HistoryScreen — "Outages" chronological timeline.
// Summary ribbon (events, longest, average), left timeline rail, crisp 2-line
// collapsed cards, smooth expandable SoC decline chart, and serene empty state.

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AppState,
  type AppStateStatus,
  Animated,
  Easing,
  FlatList,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Line, Rect } from 'react-native-svg';
import { useApp } from '../context/AppContext';
import { TabSwipeRegion } from '../components/TabSwipeRegion';
import { useTheme, withAlpha, Typography, Spacing, PAGE_GUTTER, BorderRadius } from '../theme';
import { OutageRecord } from '../types/telemetry';
import {
  Badge,
  Card,
  HeaderAction,
  HorizonAura,
  ScreenHeader,
} from '../components/ui';
import {
  BatteryLow,
  ChevronDown,
  CircleCheckBig,
  RefreshCcw,
  TriangleAlert,
} from '../components/icons';

function formatTime(ts: number): string {
  return new Date(ts).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatDuration(ms?: number): string {
  if (ms == null) return 'Ongoing';
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(totalSeconds / 3600);
  const m = Math.floor((totalSeconds % 3600) / 60);
  const s = totalSeconds % 60;
  if (h > 0) return `${h}h ${m}m`;
  if (m > 0) return `${m}m`;
  return `${s}s`;
}

function getRelativeDateStr(ts: number): string {
  const date = new Date(ts);
  const today = new Date();
  const yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);

  if (date.toDateString() === today.toDateString()) return 'Today';
  if (date.toDateString() === yesterday.toDateString()) return 'Yesterday';
  return date.toLocaleDateString([], { month: 'short', day: 'numeric' });
}

function BatteryDeclineChart({
  startSoc,
  endSoc,
  threshold,
  warningHit,
}: {
  startSoc: number;
  endSoc: number;
  threshold: number;
  warningHit: boolean;
}) {
  const { colors } = useTheme();
  const W = 300;
  const H = 68;
  const PAD = 10;
  const yFor = (soc: number) => PAD + ((100 - soc) / 100) * (H - PAD * 2);
  const x1 = PAD + 2;
  const x2 = W - PAD - 2;
  const lineCol = warningHit ? colors.danger : colors.charge;

  return (
    <Svg width="100%" height={H} viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none">
      {[100, 50, 0].map((lvl) => (
        <Line
          key={lvl}
          x1={PAD}
          y1={yFor(lvl)}
          x2={W - PAD}
          y2={yFor(lvl)}
          stroke={withAlpha(colors.textDisabled, 16)}
          strokeWidth="1"
        />
      ))}
      <Rect
        x={PAD}
        y={yFor(threshold)}
        width={W - PAD * 2}
        height={Math.max(0, yFor(0) - yFor(threshold))}
        fill={withAlpha(colors.danger, 10)}
      />
      <Line
        x1={PAD}
        y1={yFor(threshold)}
        x2={W - PAD}
        y2={yFor(threshold)}
        stroke={withAlpha(colors.danger, 45)}
        strokeWidth="1"
        strokeDasharray="4,3"
      />
      <Line
        x1={x1}
        y1={yFor(startSoc)}
        x2={x2}
        y2={yFor(endSoc)}
        stroke={lineCol}
        strokeWidth="2.5"
        strokeLinecap="round"
      />
      <Circle cx={x1} cy={yFor(startSoc)} r="3.5" fill={lineCol} />
      <Circle cx={x2} cy={yFor(endSoc)} r="3.5" fill={lineCol} />
    </Svg>
  );
}

function OngoingDuration({ startTime }: { startTime: number }) {
  const [now, setNow] = useState(Date.now);
  const { colors } = useTheme();

  useFocusEffect(
    useCallback(() => {
      let interval: ReturnType<typeof setInterval> | undefined;
      const stop = () => {
        if (interval !== undefined) {
          clearInterval(interval);
          interval = undefined;
        }
      };
      const syncTimer = (state: AppStateStatus) => {
        stop();
        if (state === 'active') {
          setNow(Date.now());
          interval = setInterval(() => setNow(Date.now()), 1000);
        }
      };
      const subscription = AppState.addEventListener('change', syncTimer);
      syncTimer(AppState.currentState);
      return () => {
        stop();
        subscription.remove();
      };
    }, [startTime]),
  );

  return (
    <Text style={[styles.duration, { color: colors.dangerText }]}>
      {formatDuration(now - startTime)}
    </Text>
  );
}

const OutageCard = React.memo(function OutageCard({
  item,
  threshold,
}: {
  item: OutageRecord;
  threshold: number;
}) {
  const [expanded, setExpanded] = React.useState(false);
  const { colors } = useTheme();
  const isOngoing = !item.endTime;
  const duration = item.endTime ? item.endTime - item.startTime : undefined;

  const startSoc = item.startBatterySoc;
  const endSoc = item.minBatterySoc ?? 100;
  const warningHit = endSoc <= threshold;
  const nodeColor = isOngoing ? colors.danger : warningHit ? colors.warning : colors.brand;

  return (
    <View style={styles.timelineRow}>
      {/* Left vertical timeline rail */}
      <View style={styles.railCol}>
        <View style={[styles.railNodeOuter, { backgroundColor: withAlpha(nodeColor, 20) }]}>
          <View style={[styles.railNodeDot, { backgroundColor: nodeColor }]} />
        </View>
        <View style={[styles.railLine, { backgroundColor: colors.divider }]} />
      </View>

      {/* Right outage card */}
      <View style={styles.railCardWrap}>
        <Card
          glowColor={isOngoing ? colors.danger : undefined}
          style={[
            styles.cardInner,
            isOngoing && { borderColor: colors.dangerBorder, backgroundColor: colors.dangerFill },
          ]}
        >
          <TouchableOpacity
            style={styles.cardTouchable}
            onPress={() => setExpanded((current) => !current)}
            disabled={isOngoing}
            accessible={!isOngoing}
            activeOpacity={0.8}
            accessibilityRole="button"
            accessibilityLabel="Outage details"
            accessibilityState={{ expanded: !isOngoing && expanded, disabled: isOngoing }}
          >
            <View style={styles.topRow}>
              <View style={styles.topLeft}>
                {isOngoing ? (
                  <Badge label="Live" tone="danger" live />
                ) : (
                  <Text style={[styles.dayLabel, { color: colors.textPrimary }]}>
                    {getRelativeDateStr(item.startTime)}
                  </Text>
                )}
                <Text style={[styles.rangeText, { color: colors.textSecondary }]}>
                  {isOngoing
                    ? `Started ${formatTime(item.startTime)}`
                    : `${formatTime(item.startTime)} – ${formatTime(item.endTime!)}`}
                </Text>
              </View>

              <View style={styles.topRight}>
                {isOngoing ? (
                  <OngoingDuration startTime={item.startTime} />
                ) : (
                  <Text style={[styles.duration, { color: colors.textPrimary }]}>
                    {formatDuration(duration)}
                  </Text>
                )}
                {!isOngoing ? (
                  <ChevronDown
                    size={16}
                    color={colors.textSecondary}
                    strokeWidth={1.85}
                    style={{ transform: [{ rotate: expanded ? '180deg' : '0deg' }] }}
                  />
                ) : null}
              </View>
            </View>

            <View style={styles.bottomRow}>
              <Text style={[styles.batterySummary, { color: colors.textSecondary }]}>
                Battery reserve
              </Text>
              <Text
                style={[
                  styles.batteryValue,
                  { color: warningHit ? colors.dangerText : colors.chargeText },
                ]}
              >
                {startSoc ?? '—'}% → {item.endBatterySoc ?? endSoc}%
              </Text>
            </View>
          </TouchableOpacity>

          {expanded && !isOngoing ? (
            <View style={[styles.expanded, { borderTopColor: colors.divider }]}>
              <View
                style={[
                  styles.chartWrap,
                  { backgroundColor: colors.surface2, borderColor: colors.border },
                ]}
              >
                {startSoc != null ? (
                  <BatteryDeclineChart
                    startSoc={startSoc}
                    endSoc={endSoc}
                    threshold={threshold}
                    warningHit={warningHit}
                  />
                ) : null}
                <View style={styles.chartLegend}>
                  <View style={styles.legendItem}>
                    <View
                      style={[
                        styles.legendSwatch,
                        { backgroundColor: warningHit ? colors.danger : colors.charge },
                      ]}
                    />
                    <Text style={[styles.legendText, { color: colors.textSecondary }]}>
                      Charge level
                    </Text>
                  </View>
                  <View style={styles.legendItem}>
                    <View
                      style={[
                        styles.legendSwatch,
                        { backgroundColor: withAlpha(colors.danger, 45) },
                      ]}
                    />
                    <Text style={[styles.legendText, { color: colors.textSecondary }]}>
                      Warning ({threshold}%)
                    </Text>
                  </View>
                </View>
              </View>

              <View style={styles.metaRow}>
                <View style={styles.metaCol}>
                  <Text style={[styles.metaLabel, { color: colors.textSecondary }]}>Peak load</Text>
                  <Text style={[styles.metaValue, { color: colors.textPrimary }]}>
                    {item.maxLoadW != null ? `${Math.round(item.maxLoadW)} W` : '—'}
                  </Text>
                </View>
                <View style={[styles.metaCol, styles.metaColEnd]}>
                  <Text style={[styles.metaLabel, { color: colors.textSecondary }]}>Lowest reserve</Text>
                  <Text
                    style={[
                      styles.metaValue,
                      { color: warningHit ? colors.dangerText : colors.textPrimary },
                    ]}
                  >
                    {endSoc}%
                  </Text>
                </View>
              </View>

              <View style={styles.timeline}>
                <View style={styles.timelineEvent}>
                  <TriangleAlert size={13} color={colors.chargeText} strokeWidth={2} />
                  <Text style={[styles.timelineText, { color: colors.textSecondary }]}>
                    {formatTime(item.startTime)} outage started ({startSoc ?? 'unknown'}%)
                  </Text>
                </View>
                {warningHit ? (
                  <View style={styles.timelineEvent}>
                    <BatteryLow size={13} color={colors.dangerText} strokeWidth={2} />
                    <Text style={[styles.timelineText, { color: colors.textSecondary }]}>
                      Reached warning threshold ({threshold}%)
                    </Text>
                  </View>
                ) : null}
                {item.endTime ? (
                  <View style={styles.timelineEvent}>
                    <CircleCheckBig size={13} color={colors.successText} strokeWidth={2} />
                    <Text style={[styles.timelineText, { color: colors.textSecondary }]}>
                      {formatTime(item.endTime)} grid restored ({item.endBatterySoc ?? 'unknown'}%)
                    </Text>
                  </View>
                ) : null}
              </View>
            </View>
          ) : null}
        </Card>
      </View>
    </View>
  );
});

export function HistoryScreen() {
  const { outageHistory, reloadHistory, settings } = useApp();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const spinValue = useRef(new Animated.Value(0)).current;
  const threshold = settings?.batteryWarningThreshold ?? 20;

  useEffect(() => {
    reloadHistory();
  }, []);

  const handleRefresh = () => {
    spinValue.setValue(0);
    Animated.timing(spinValue, {
      toValue: 1,
      duration: 550,
      easing: Easing.linear,
      useNativeDriver: true,
    }).start();
    reloadHistory();
  };

  const spin = spinValue.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '360deg'],
  });

  const sortedHistory = useMemo(() => [...outageHistory].reverse(), [outageHistory]);

  const stats = useMemo(() => {
    const completed = sortedHistory.filter((r) => r.endTime != null);
    const durations = completed.map((r) => Math.max(0, r.endTime! - r.startTime));
    const longest = durations.length > 0 ? Math.max(...durations) : 0;
    const avg = durations.length > 0 ? durations.reduce((a, b) => a + b, 0) / durations.length : 0;
    return { count: sortedHistory.length, longest, avg, hasCompleted: completed.length > 0 };
  }, [sortedHistory]);

  const hasOngoing = sortedHistory.some((r) => !r.endTime);

  const renderItem = useCallback(
    ({ item }: { item: OutageRecord }) => <OutageCard item={item} threshold={threshold} />,
    [threshold],
  );

  return (
    <View style={[styles.root, { backgroundColor: colors.background }]}>
      <HorizonAura tone={hasOngoing ? 'critical' : 'grid'} height={220} />

      <ScreenHeader
        transparent
        title="Outages"
        subtitle={`${stats.count} event${stats.count !== 1 ? 's' : ''} recorded`}
        right={
          <HeaderAction
            onPress={handleRefresh}
            icon={
              <Animated.View style={{ transform: [{ rotate: spin }] }}>
                <RefreshCcw size={18} color={colors.brand} strokeWidth={1.9} />
              </Animated.View>
            }
            accessibilityLabel="Refresh history"
            testID="refresh-history-button"
          />
        }
      />

      <TabSwipeRegion>
        {sortedHistory.length === 0 ? (
          <View style={styles.emptyState}>
            <View
              style={[
                styles.emptyIconWrap,
                { backgroundColor: colors.successFill, borderColor: colors.successBorder },
              ]}
            >
              <CircleCheckBig size={36} color={colors.success} strokeWidth={1.75} />
            </View>
            <Text style={[styles.emptyTitle, { color: colors.textPrimary }]}>
              Grid has been steady
            </Text>
            <Text style={[styles.emptySubtitle, { color: colors.textSecondary }]}>
              No power cuts recorded yet. Any outage will appear here with battery impact and duration.
            </Text>
          </View>
        ) : (
          <FlatList
            data={sortedHistory}
            keyExtractor={(item) => item.id}
            renderItem={renderItem}
            ListHeaderComponent={
              <Card variant="default" style={styles.summaryRibbon}>
                <View style={styles.summaryCol}>
                  <Text style={[styles.summaryValue, { color: colors.textPrimary }]}>
                    {stats.count}
                  </Text>
                  <Text style={[styles.summaryLabel, { color: colors.textSecondary }]}>
                    Logged
                  </Text>
                </View>
                <View style={[styles.summarySep, { backgroundColor: colors.divider }]} />
                <View style={styles.summaryCol}>
                  <Text style={[styles.summaryValue, { color: colors.textPrimary }]}>
                    {stats.hasCompleted ? formatDuration(stats.longest) : '—'}
                  </Text>
                  <Text style={[styles.summaryLabel, { color: colors.textSecondary }]}>
                    Longest
                  </Text>
                </View>
                <View style={[styles.summarySep, { backgroundColor: colors.divider }]} />
                <View style={styles.summaryCol}>
                  <Text style={[styles.summaryValue, { color: colors.textPrimary }]}>
                    {stats.hasCompleted ? formatDuration(stats.avg) : '—'}
                  </Text>
                  <Text style={[styles.summaryLabel, { color: colors.textSecondary }]}>
                    Average
                  </Text>
                </View>
              </Card>
            }
            contentContainerStyle={[
              styles.listContent,
              {
                paddingLeft: PAGE_GUTTER + insets.left,
                paddingRight: PAGE_GUTTER + insets.right,
                paddingBottom: 112 + insets.bottom,
              },
            ]}
            showsVerticalScrollIndicator={false}
          />
        )}
      </TabSwipeRegion>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  listContent: {
    paddingTop: Spacing.xs,
    width: '100%',
    maxWidth: 640,
    alignSelf: 'center',
  },
  summaryRibbon: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: Spacing.md,
    marginBottom: Spacing.lg,
  },
  summaryCol: {
    flex: 1,
    alignItems: 'center',
  },
  summarySep: {
    width: 1,
    height: 28,
  },
  summaryValue: {
    fontFamily: Typography.fontFamily.displayBold,
    fontSize: Typography.fontSize.lg,
    fontVariant: ['tabular-nums'],
    letterSpacing: -0.3,
  },
  summaryLabel: {
    fontFamily: Typography.fontFamily.regular,
    fontSize: 11.5,
    marginTop: 2,
  },
  timelineRow: {
    flexDirection: 'row',
    alignItems: 'stretch',
  },
  railCol: {
    width: 24,
    alignItems: 'center',
    paddingTop: 18,
  },
  railNodeOuter: {
    width: 18,
    height: 18,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  railNodeDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  railLine: {
    width: 2,
    flex: 1,
    marginTop: 4,
  },
  railCardWrap: {
    flex: 1,
    paddingLeft: Spacing.sm,
    paddingBottom: Spacing.md,
  },
  cardInner: {
    padding: 0,
  },
  cardTouchable: {
    paddingHorizontal: Spacing.base,
    paddingVertical: Spacing.md,
    minHeight: 68,
    justifyContent: 'center',
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
  topLeft: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    columnGap: Spacing.sm,
    rowGap: 2,
    flexShrink: 1,
  },
  dayLabel: {
    fontFamily: Typography.fontFamily.semiBold,
    fontSize: Typography.fontSize.base,
  },
  rangeText: {
    fontFamily: Typography.fontFamily.regular,
    fontSize: Typography.fontSize.xs,
    flexShrink: 1,
  },
  topRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  duration: {
    fontFamily: Typography.fontFamily.monoMedium,
    fontSize: Typography.fontSize.base,
    fontVariant: ['tabular-nums'],
  },
  bottomRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: Spacing.sm,
  },
  batterySummary: {
    fontFamily: Typography.fontFamily.regular,
    fontSize: Typography.fontSize.xs,
  },
  batteryValue: {
    fontFamily: Typography.fontFamily.monoMedium,
    fontSize: Typography.fontSize.xs,
    fontVariant: ['tabular-nums'],
  },
  expanded: {
    borderTopWidth: 1,
    padding: Spacing.base,
    paddingTop: Spacing.md,
  },
  chartWrap: {
    borderRadius: BorderRadius.md,
    borderWidth: 1,
    padding: Spacing.sm,
    marginBottom: Spacing.md,
    overflow: 'hidden',
  },
  chartLegend: {
    flexDirection: 'row',
    gap: Spacing.lg,
    marginTop: Spacing.xs,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  legendSwatch: {
    width: 10,
    height: 3,
    borderRadius: 1.5,
  },
  legendText: {
    fontFamily: Typography.fontFamily.regular,
    fontSize: 11.5,
  },
  metaRow: {
    flexDirection: 'row',
    marginBottom: Spacing.md,
  },
  metaCol: {
    flex: 1,
  },
  metaColEnd: {
    alignItems: 'flex-end',
  },
  metaLabel: {
    fontFamily: Typography.fontFamily.regular,
    fontSize: Typography.fontSize.xs,
  },
  metaValue: {
    fontFamily: Typography.fontFamily.monoMedium,
    fontSize: Typography.fontSize.base,
    fontVariant: ['tabular-nums'],
    marginTop: 2,
  },
  timeline: {
    gap: Spacing.sm,
  },
  timelineEvent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  timelineText: {
    fontFamily: Typography.fontFamily.regular,
    fontSize: Typography.fontSize.xs,
    flex: 1,
    lineHeight: 17,
  },
  emptyState: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing['2xl'],
    paddingBottom: 96,
  },
  emptyIconWrap: {
    width: 76,
    height: 76,
    borderRadius: 26,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.lg,
  },
  emptyTitle: {
    fontFamily: Typography.fontFamily.displayBold,
    fontSize: Typography.fontSize.xl,
    marginBottom: Spacing.xs,
    textAlign: 'center',
  },
  emptySubtitle: {
    fontFamily: Typography.fontFamily.regular,
    fontSize: Typography.fontSize.sm,
    textAlign: 'center',
    lineHeight: 20,
    maxWidth: 290,
  },
});

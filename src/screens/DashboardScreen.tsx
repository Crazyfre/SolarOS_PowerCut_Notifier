// DashboardScreen — Helios Instrument overview.
// Signature Live Horizon Aura responds to real-time solar/grid/outage state.
// Eliminates redundant 4-across stats & System Health duplication in favor of:
//   1. Adaptive Status Strip (quiet pill when healthy, command banner on outage)
//   2. Hero Power Flow Stage (curved busbars + 5 custom solar SVG icons)
//   3. Battery Reserve Card (40px figure + Reanimated charging sheen Gauge)
//   4. Spacious 2-column Today's Energy pair (Solar + Home load)
//   5. Optional compact Home Zone strip + smooth collapsible Live Telemetry drawer

import React, { useState, useCallback, useEffect, memo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  RefreshControl,
  Pressable,
  ActivityIndicator,
  AppState,
} from 'react-native';
import Animated, {
  FadeInDown,
  FadeOutUp,
  LinearTransition,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import { useApp } from '../context/AppContext';
import { useTheme, Typography, Spacing, PAGE_GUTTER, BorderRadius } from '../theme';
import { PowerFlowDiagram } from '../components/PowerFlowDiagram';
import { TabSwipeRegion } from '../components/TabSwipeRegion';
import { useNavigation, useIsFocused } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Store } from '../storage/secureStore';
import { isRunningInExpoGo } from '../services/notifications';
import { GeofenceStore } from '../storage/geofenceStore';
import OutageAlarm from '../../modules/outage-alarm';
import {
  AuraTone,
  Badge,
  Banner,
  BannerVariant,
  Card,
  Gauge,
  HeaderAction,
  HorizonAura,
  ScreenHeader,
  SectionHeader,
  StatusDot,
} from '../components/ui';
import { ChevronDown, MapPin, Radio, Settings } from '../components/icons';
import { HomeLoadIcon, LiveBatteryIcon, PvArrayIcon } from '../components/icons/solar';
import { haptics } from '../utils/haptics';

function formatPower(watts: number): string {
  const abs = Math.abs(watts);
  if (abs >= 1000) return `${(watts / 1000).toFixed(2)} kW`;
  return `${Math.round(watts)} W`;
}

function useVisualClock(timestamp: number | null) {
  const [nowTick, setNowTick] = useState(Date.now);
  const isFocused = useIsFocused();

  useEffect(() => {
    if (!isFocused || !timestamp) return;
    let interval: ReturnType<typeof setInterval> | undefined;
    const sync = (state: typeof AppState.currentState) => {
      if (interval !== undefined) {
        clearInterval(interval);
        interval = undefined;
      }
      if (state === 'active') {
        setNowTick(Date.now());
        interval = setInterval(() => setNowTick(Date.now()), 5000);
      }
    };
    const subscription = AppState.addEventListener('change', sync);
    sync(AppState.currentState);
    return () => {
      if (interval !== undefined) clearInterval(interval);
      subscription.remove();
    };
  }, [isFocused, timestamp]);

  return nowTick;
}

const STALE_SOURCE_THRESHOLD_MS = 15 * 60 * 1000;

function formatRelativeAge(diffMs: number, fallbackTime: number): string {
  const diffSecs = Math.max(0, Math.floor(diffMs / 1000));
  const diffMins = Math.floor(diffSecs / 60);
  if (diffSecs < 10) return 'just now';
  if (diffSecs < 60) return `${diffSecs}s ago`;
  if (diffMins < 60) return `${diffMins} min ago`;
  const diffHours = Math.floor(diffMins / 60);
  if (diffHours < 24) return `${diffHours}h ${diffMins % 60}m ago`;
  return new Date(fallbackTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

const DashboardHeader = memo(function DashboardHeader({
  lastFetchTime,
  sourceTimestampMs,
  isFetching,
}: {
  lastFetchTime: number | null;
  sourceTimestampMs?: number | null;
  isFetching: boolean;
}) {
  const { colors } = useTheme();
  const navigation = useNavigation<any>();
  const nowTick = useVisualClock(lastFetchTime);

  let subtitle = 'Connecting…';
  if (lastFetchTime) {
    subtitle = `Updated ${formatRelativeAge(nowTick - lastFetchTime, lastFetchTime)}`;
    if (sourceTimestampMs && nowTick - sourceTimestampMs >= STALE_SOURCE_THRESHOLD_MS) {
      subtitle += ` (inverter ${formatRelativeAge(nowTick - sourceTimestampMs, sourceTimestampMs)})`;
    }
  }

  return (
    <ScreenHeader
      transparent
      title="SolarGuard"
      subtitle={subtitle}
      liveSubtitle={!!lastFetchTime}
      right={
        <View style={styles.headerActions}>
          {isFetching ? (
            <ActivityIndicator size="small" color={colors.brand} style={{ marginRight: Spacing.sm }} />
          ) : null}
          <HeaderAction
            onPress={() => navigation.navigate('Settings')}
            icon={<Settings size={19} color={colors.textPrimary} strokeWidth={1.85} />}
            accessibilityLabel="Settings"
            testID="settings-button"
          />
        </View>
      }
    />
  );
});

const OngoingElapsed = memo(function OngoingElapsed({ outageStart }: { outageStart: number | null }) {
  const nowTick = useVisualClock(outageStart);
  if (!outageStart) return <Text>—</Text>;
  const secs = Math.max(0, Math.floor((nowTick - outageStart) / 1000));
  const h = Math.floor(secs / 3600);
  const m = Math.floor((secs % 3600) / 60);
  const s = secs % 60;
  if (h > 0) return <Text>{`${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`}</Text>;
  return <Text>{`${m}:${String(s).padStart(2, '0')}`}</Text>;
});

export function DashboardScreen() {
  const { telemetry, isFetching, fetchError, refreshTelemetry, lastFetchTime, updateInfo, updateState, installUpdate, settings, logout } = useApp();
  const { colors, shadows } = useTheme();
  const insets = useSafeAreaInsets();
  const [outageStart, setOutageStart] = useState<number | null>(null);
  const [diagExpanded, setDiagExpanded] = useState(false);
  const [zoneState, setZoneState] = useState<{ inside: boolean | null } | null>(null);
  const chevronRot = useSharedValue(0);

  const isGridOn = telemetry?.gridRelayStatus === 'on';
  const isOutage = telemetry?.gridRelayStatus === 'off';
  const batteryIsCharging = telemetry?.batteryStatus === 'CHARGE';
  const batteryIsDischarging = telemetry?.batteryStatus === 'DISCHARGE';
  const warningThreshold = settings?.batteryWarningThreshold ?? 20;
  const soc = telemetry?.batterySoc ?? 0;
  const isCritical = isOutage && (telemetry?.batterySoc ?? 100) <= warningThreshold;
  const isGeofenced = settings?.monitoringMode === 'geofenced' && !!settings?.homeZone;

  const auraTone: AuraTone = isCritical
    ? 'critical'
    : isOutage
      ? 'battery'
      : (telemetry?.pvPower ?? 0) > 200
        ? 'solar'
        : 'grid';

  useEffect(() => {
    if (!isGeofenced) {
      setZoneState(null);
      return;
    }
    let active = true;
    const load = async () => {
      const state = await GeofenceStore.getState();
      if (active) setZoneState({ inside: state.inside });
    };
    load();
    const interval = setInterval(load, 15000);
    return () => {
      active = false;
      clearInterval(interval);
    };
  }, [isGeofenced, telemetry]);

  useEffect(() => {
    Store.getOutageStartTime().then(setOutageStart);
  }, [telemetry]);

  const onRefresh = useCallback(async () => {
    await refreshTelemetry();
    const ts = await Store.getOutageStartTime();
    setOutageStart(ts);
  }, [refreshTelemetry]);

  const batteryCapacity = settings?.batteryCapacity ?? 5.12;

  const getBackupTimeText = (): string => {
    if (!telemetry) return '—';
    const currentSoc = telemetry.batterySoc ?? 0;
    const load = telemetry.usePower ?? Math.abs(telemetry.batteryPower ?? 0) ?? 300;
    const usableEnergyWh = batteryCapacity * 1000 * (currentSoc / 100);
    const actualLoad = load > 0 ? load : 100;
    const totalMins = Math.round((usableEnergyWh / actualLoad) * 60);
    const h = Math.floor(totalMins / 60);
    const m = totalMins % 60;
    return h > 0 ? `${h}h ${m}m` : `${m}m`;
  };

  const batteryColor = batteryIsCharging
    ? colors.charge
    : batteryIsDischarging
      ? colors.discharge
      : soc <= warningThreshold
        ? colors.danger
        : soc <= 50
          ? colors.warning
          : colors.success;

  const resolveBanner = (): {
    variant: BannerVariant;
    title: string;
    subtitle?: string;
    trailing?: string;
    metrics?: { label: string; value: React.ReactNode }[];
    actions?: { label: string; onPress: () => void }[];
    onPress?: () => void;
    infoTone?: 'info' | 'brand';
  } | null => {
    if (telemetry && isCritical) {
      return {
        variant: 'critical',
        title: 'Battery critical',
        subtitle: 'Grid offline and reserve is below your warning limit.',
        metrics: [
          { label: 'Elapsed', value: <OngoingElapsed outageStart={outageStart} /> },
          { label: 'Charge', value: `${Math.round(soc)}%` },
          { label: 'Remaining', value: getBackupTimeText() },
        ],
        actions: [
          {
            label: 'Silence alarm',
            onPress: () => {
              try {
                OutageAlarm.stopAlarm();
              } catch {}
            },
          },
        ],
      };
    }
    if (telemetry && isOutage) {
      return {
        variant: 'battery',
        title: 'Running on battery',
        subtitle: isGeofenced && zoneState?.inside === false
          ? 'Grid offline. Outside your home zone, so alerts are notification-only.'
          : 'Grid offline. Home loads are running on stored energy.',
        metrics: [
          { label: 'Elapsed', value: <OngoingElapsed outageStart={outageStart} /> },
          { label: 'Charge', value: `${Math.round(soc)}%` },
          { label: 'Remaining', value: getBackupTimeText() },
        ],
      };
    }
    if (telemetry && isGridOn) {
      const wire = telemetry.wirePower ?? 0;
      const isExporting = wire < 0;
      const trailing = isExporting
        ? `Export ${formatPower(Math.abs(wire))}`
        : wire > 0
          ? `Import ${formatPower(wire)}`
          : 'Standby';
      return {
        variant: 'connected',
        title: 'Grid connected',
        trailing,
      };
    }
    if (fetchError) {
      const isAuth = fetchError.includes('Session expired');
      return {
        variant: 'error',
        title: isAuth ? 'Sign in required' : 'Connection issue',
        subtitle: fetchError,
        actions: isAuth ? [{ label: 'Sign in', onPress: () => logout() }] : undefined,
      };
    }
    if (updateInfo?.updateAvailable) {
      if (updateState.status === 'downloading') {
        return {
          variant: 'info',
          title: 'Downloading update',
          subtitle: `Version ${updateInfo.latestVersion} · ${updateState.progress}%`,
        };
      }
      if (updateState.status === 'ready') {
        return {
          variant: 'info',
          infoTone: 'brand',
          title: 'Update ready to install',
          subtitle: `Version ${updateInfo.latestVersion} downloaded and verified.`,
          actions: [{ label: 'Install', onPress: installUpdate }],
          onPress: installUpdate,
        };
      }
      if (updateState.status === 'error') {
        return {
          variant: 'info',
          title: 'Update available',
          subtitle: `Version ${updateInfo.latestVersion} download failed. Tap to retry.`,
          actions: [{ label: 'Retry', onPress: installUpdate }],
          onPress: installUpdate,
        };
      }
      return {
        variant: 'info',
        title: 'Update available',
        subtitle: `Version ${updateInfo.latestVersion} is ready to install.`,
        onPress: installUpdate,
      };
    }
    if (isRunningInExpoGo()) {
      return {
        variant: 'info',
        infoTone: 'brand',
        title: 'Running in Expo Go',
        subtitle: 'Push alarms require a development build.',
      };
    }
    return null;
  };

  const banner = resolveBanner();

  const toggleDiagnostics = () => {
    haptics.selection();
    const next = !diagExpanded;
    setDiagExpanded(next);
    chevronRot.value = withSpring(next ? 180 : 0, { damping: 20, stiffness: 260 });
  };

  const chevronStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${chevronRot.value}deg` }],
  }));

  const rawRows: [string, string][] = telemetry
    ? [
        ['gridRelayStatus', telemetry.gridRelayStatus],
        ['wireStatus', telemetry.wireStatus ?? '—'],
        ['wirePower', `${telemetry.wirePower ?? 0} W`],
        ['batteryStatus', telemetry.batteryStatus],
        ['batterySoc', `${telemetry.batterySoc ?? 0}%`],
        ['batteryBv', `${telemetry.batteryBv ?? 0} V`],
        ['batteryPower', `${telemetry.batteryPower ?? 0} W`],
        ['usePower', `${telemetry.usePower ?? 0} W`],
        ['pvPower', `${telemetry.pvPower ?? 0} W`],
        ...(telemetry.sourceTimestampMs
          ? [['inverterTimestamp', new Date(telemetry.sourceTimestampMs).toLocaleString()] as [string, string]]
          : []),
      ]
    : [];

  return (
    <View style={[styles.root, { backgroundColor: colors.background }]}>
      <HorizonAura tone={auraTone} height={290} />

      <DashboardHeader
        lastFetchTime={lastFetchTime}
        sourceTimestampMs={telemetry?.sourceTimestampMs ?? null}
        isFetching={isFetching}
      />

      <TabSwipeRegion>
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={[
            styles.scrollContent,
            {
              paddingLeft: PAGE_GUTTER + insets.left,
              paddingRight: PAGE_GUTTER + insets.right,
              paddingBottom: 108 + insets.bottom,
            },
          ]}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={isFetching}
              onRefresh={onRefresh}
              tintColor={colors.brand}
              colors={[colors.brand]}
            />
          }
        >
          {!telemetry && !fetchError && !isFetching ? (
            <View style={styles.emptyState}>
              <Radio size={44} color={colors.textDisabled} style={{ marginBottom: Spacing.md }} />
              <Text style={[styles.emptyText, { color: colors.textSecondary }]}>
                Waiting for inverter telemetry…
              </Text>
            </View>
          ) : null}

          {banner ? (
            <View style={styles.bannerWrap} key={banner.variant + banner.title}>
              <Banner
                variant={banner.variant}
                title={banner.title}
                subtitle={banner.subtitle}
                trailing={banner.trailing}
                metrics={banner.metrics}
                actions={banner.actions}
                onPress={banner.onPress}
                infoTone={banner.infoTone}
                testID="status-banner"
              />
            </View>
          ) : null}

          {telemetry ? (
            <>
              {/* Hero Stage — Live Power Flow */}
              <Card variant="stage" style={styles.flowCard}>
                <PowerFlowDiagram
                  gridOn={!!isGridOn}
                  pvPower={telemetry.pvPower}
                  batteryStatus={telemetry.batteryStatus}
                  batteryPower={telemetry.batteryPower}
                  batteryBv={telemetry.batteryBv}
                  usePower={telemetry.usePower}
                  wirePower={telemetry.wirePower}
                  batterySoc={telemetry.batterySoc}
                />
              </Card>

              {/* Battery Reserve */}
              <SectionHeader
                title="Battery reserve"
                right={
                  <Badge
                    label={`${getBackupTimeText()} left`}
                    tone={soc <= warningThreshold ? 'danger' : 'neutral'}
                  />
                }
              />
              <Card>
                <View style={styles.batteryTopRow}>
                  <View style={styles.batteryLeft}>
                    <View style={[styles.batteryIconWrap, { backgroundColor: colors.surface2 }]}>
                      <LiveBatteryIcon
                        size={24}
                        color={batteryColor}
                        soc={soc}
                        status={telemetry.batteryStatus}
                      />
                    </View>
                    <View>
                      <Text style={[styles.batteryPercent, { color: colors.textPrimary }]}>
                        {Math.round(soc)}
                        <Text style={[styles.batteryPercentUnit, { color: colors.textSecondary }]}>%</Text>
                      </Text>
                      <Text style={[styles.batterySub, { color: colors.textSecondary }]}>
                        {batteryIsCharging
                          ? 'Charging'
                          : batteryIsDischarging
                            ? 'Discharging'
                            : 'Idle'}
                        {`  ${(telemetry.batteryBv ?? 0).toFixed(1)} V`}
                      </Text>
                    </View>
                  </View>

                  <View style={styles.batteryRight}>
                    <Text
                      style={[
                        styles.batteryPowerText,
                        { color: batteryIsCharging ? colors.chargeText : batteryIsDischarging ? colors.dischargeText : colors.textSecondary },
                      ]}
                    >
                      {telemetry.batteryStatus === 'IDLE'
                        ? '0 W'
                        : `${batteryIsCharging ? '+' : '−'}${formatPower(Math.abs(telemetry.batteryPower ?? 0))}`}
                    </Text>
                    {soc <= warningThreshold ? (
                      <Badge label="Low reserve" tone="danger" style={{ marginTop: 4 }} />
                    ) : null}
                  </View>
                </View>

                <View style={{ marginTop: Spacing.md }}>
                  <Gauge
                    value={soc}
                    color={batteryColor}
                    charging={batteryIsCharging}
                  />
                </View>
              </Card>

              {/* Today's Energy — Spacious 2-column pair (replaces cramped 4-across) */}
              <SectionHeader title="Today's energy" />
              <View style={styles.pairRow}>
                <View
                  testID="card-solar"
                  style={[
                    styles.energyTile,
                    { backgroundColor: colors.surface1, borderColor: colors.border },
                    shadows.card as object,
                  ]}
                >
                  <View style={styles.energyTileHead}>
                    <View style={[styles.tileIconChip, { backgroundColor: colors.brandFill }]}>
                      <PvArrayIcon size={18} color={colors.brand} active={(telemetry.pvPower ?? 0) > 0} />
                    </View>
                    <Text style={[styles.tileLabel, { color: colors.textSecondary }]}>Solar</Text>
                  </View>
                  <View style={styles.tileFigureRow}>
                    <Text style={[styles.tileFigure, { color: colors.textPrimary }]}>
                      {(telemetry.generationValue ?? 0).toFixed(1)}
                    </Text>
                    <Text style={[styles.tileUnit, { color: colors.textSecondary }]}>kWh</Text>
                  </View>
                  <Text style={[styles.tileFoot, { color: colors.brandBright }]}>
                    {formatPower(telemetry.pvPower ?? 0)} now
                  </Text>
                </View>

                <View
                  testID="card-load"
                  style={[
                    styles.energyTile,
                    { backgroundColor: colors.surface1, borderColor: colors.border },
                    shadows.card as object,
                  ]}
                >
                  <View style={styles.energyTileHead}>
                    <View style={[styles.tileIconChip, { backgroundColor: colors.surface2 }]}>
                      <HomeLoadIcon
                        size={18}
                        color={colors.textPrimary}
                        active={(telemetry.usePower ?? 0) > 0}
                        windowColor={colors.brand}
                      />
                    </View>
                    <Text style={[styles.tileLabel, { color: colors.textSecondary }]}>Home load</Text>
                  </View>
                  <View style={styles.tileFigureRow}>
                    <Text style={[styles.tileFigure, { color: colors.textPrimary }]}>
                      {(telemetry.useValue ?? 0).toFixed(1)}
                    </Text>
                    <Text style={[styles.tileUnit, { color: colors.textSecondary }]}>kWh</Text>
                  </View>
                  <Text style={[styles.tileFoot, { color: colors.textSecondary }]}>
                    {formatPower(telemetry.usePower ?? 0)} now
                  </Text>
                </View>
              </View>

              {/* Compact Home Zone strip (only when geofencing is active) */}
              {isGeofenced ? (
                <View
                  style={[
                    styles.zoneStrip,
                    { backgroundColor: colors.surface1, borderColor: colors.border },
                    shadows.card as object,
                  ]}
                >
                  <View style={styles.zoneLeft}>
                    <MapPin
                      size={16}
                      color={zoneState?.inside === false ? colors.warning : colors.success}
                      strokeWidth={1.85}
                    />
                    <Text style={[styles.zoneText, { color: colors.textPrimary }]}>
                      {zoneState?.inside === false ? 'Outside home zone' : 'Inside home zone'}
                    </Text>
                  </View>
                  <StatusDot
                    size={7}
                    color={zoneState?.inside === false ? colors.warning : colors.success}
                    mode="breathing"
                  />
                </View>
              ) : null}

              {/* Collapsible Live Telemetry drawer */}
              <Animated.View layout={LinearTransition.springify().damping(20)}>
                <Pressable
                  onPress={toggleDiagnostics}
                  accessibilityRole="button"
                  accessibilityLabel="Toggle live telemetry"
                  accessibilityState={{ expanded: diagExpanded }}
                  style={[
                    styles.diagToggle,
                    { backgroundColor: colors.surface1, borderColor: colors.border },
                  ]}
                >
                  <Text style={[styles.diagToggleLabel, { color: colors.textPrimary }]}>
                    Live telemetry
                  </Text>
                  <Animated.View style={chevronStyle}>
                    <ChevronDown size={18} color={colors.textSecondary} strokeWidth={1.85} />
                  </Animated.View>
                </Pressable>

                {diagExpanded ? (
                  <Animated.View
                    entering={FadeInDown.duration(180)}
                    exiting={FadeOutUp.duration(130)}
                  >
                    <Card variant="subtle" style={styles.diagCard}>
                      {rawRows.map(([key, val], idx) => (
                        <View
                          key={key}
                          style={[
                            styles.rawRow,
                            idx > 0 && { borderTopWidth: 1, borderTopColor: colors.divider },
                          ]}
                        >
                          <Text style={[styles.rawKey, { color: colors.textSecondary }]}>{key}</Text>
                          <Text
                            style={[
                              styles.rawVal,
                              { color: colors.textPrimary },
                              key === 'gridRelayStatus' && {
                                color: val === 'on' ? colors.successText : colors.dangerText,
                              },
                            ]}
                          >
                            {val}
                          </Text>
                        </View>
                      ))}
                    </Card>
                  </Animated.View>
                ) : null}
              </Animated.View>
            </>
          ) : null}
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
    flex: 1,
  },
  scrollContent: {
    paddingTop: Spacing.xs,
    width: '100%',
    maxWidth: 640,
    alignSelf: 'center',
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  bannerWrap: {
    marginBottom: Spacing.md,
  },
  emptyState: {
    alignItems: 'center',
    paddingVertical: Spacing['5xl'],
  },
  emptyText: {
    fontFamily: Typography.fontFamily.regular,
    fontSize: Typography.fontSize.base,
  },
  flowCard: {
    alignItems: 'center',
    paddingVertical: Spacing.base,
  },
  batteryTopRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.md,
  },
  batteryLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
  },
  batteryIconWrap: {
    width: 48,
    height: 48,
    borderRadius: BorderRadius.lg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  batteryPercent: {
    fontFamily: Typography.fontFamily.displayBold,
    fontSize: Typography.fontSize['4xl'] - 4,
    lineHeight: 40,
    fontVariant: ['tabular-nums'],
    letterSpacing: -1.1,
  },
  batteryPercentUnit: {
    fontSize: Typography.fontSize.xl,
  },
  batterySub: {
    fontFamily: Typography.fontFamily.regular,
    fontSize: Typography.fontSize.xs,
    marginTop: 2,
  },
  batteryRight: {
    alignItems: 'flex-end',
  },
  batteryPowerText: {
    fontFamily: Typography.fontFamily.monoMedium,
    fontSize: Typography.fontSize.base,
    fontVariant: ['tabular-nums'],
  },
  pairRow: {
    flexDirection: 'row',
    gap: Spacing.md,
  },
  energyTile: {
    flex: 1,
    borderRadius: BorderRadius.card,
    borderWidth: 1,
    padding: Spacing.base,
  },
  energyTileHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    marginBottom: Spacing.md,
  },
  tileIconChip: {
    width: 32,
    height: 32,
    borderRadius: BorderRadius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tileLabel: {
    fontFamily: Typography.fontFamily.medium,
    fontSize: Typography.fontSize.sm,
  },
  tileFigureRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 5,
  },
  tileFigure: {
    fontFamily: Typography.fontFamily.displayBold,
    fontSize: Typography.fontSize['2xl'],
    fontVariant: ['tabular-nums'],
    letterSpacing: -0.6,
  },
  tileUnit: {
    fontFamily: Typography.fontFamily.regular,
    fontSize: Typography.fontSize.xs,
  },
  tileFoot: {
    fontFamily: Typography.fontFamily.monoMedium,
    fontSize: Typography.fontSize.xs,
    fontVariant: ['tabular-nums'],
    marginTop: 4,
  },
  zoneStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: Spacing.md,
    paddingHorizontal: Spacing.base,
    paddingVertical: Spacing.md,
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
  },
  zoneLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  zoneText: {
    fontFamily: Typography.fontFamily.medium,
    fontSize: Typography.fontSize.sm,
  },
  diagToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.base,
    paddingVertical: Spacing.md,
    marginTop: Spacing.md,
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    minHeight: 50,
  },
  diagToggleLabel: {
    fontFamily: Typography.fontFamily.semiBold,
    fontSize: Typography.fontSize.sm,
  },
  diagCard: {
    marginTop: Spacing.sm,
    paddingVertical: Spacing.xs,
    paddingHorizontal: Spacing.md,
  },
  rawRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 9,
  },
  rawKey: {
    fontFamily: Typography.fontFamily.mono,
    fontSize: Typography.fontSize.xs,
  },
  rawVal: {
    fontFamily: Typography.fontFamily.monoMedium,
    fontSize: Typography.fontSize.xs,
    fontVariant: ['tabular-nums'],
    flexShrink: 1,
    textAlign: 'right',
    marginLeft: Spacing.sm,
  },
});

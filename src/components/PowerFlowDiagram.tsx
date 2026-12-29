// PowerFlowDiagram — SolarGuard's signature live energy instrument.
// Uses the 5 bespoke Helios SVG icons (PvArrayIcon, InverterCoreIcon,
// GridPylonIcon, HomeLoadIcon, LiveBatteryIcon) connected by precision busbars
// with Reanimated UI-thread wattage-scaled energy pulses and tap-to-inspect details.

import React, { useEffect, useRef, useState, memo } from 'react';
import {
  AppState,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { useIsFocused } from '@react-navigation/native';
import Animated, {
  cancelAnimation,
  Easing,
  FadeIn,
  FadeOut,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle, Line } from 'react-native-svg';
import { useTheme, withAlpha, Typography, Spacing, BorderRadius } from '../theme';
import {
  GridPylonIcon,
  HomeLoadIcon,
  InverterCoreIcon,
  LiveBatteryIcon,
  PvArrayIcon,
} from './icons/solar';
import { haptics } from '../utils/haptics';

interface PowerFlowProps {
  gridOn: boolean;
  pvPower?: number;
  batteryStatus: 'CHARGE' | 'DISCHARGE' | 'IDLE' | string;
  batteryPower?: number;
  batteryBv?: number;
  usePower?: number;
  wirePower?: number;
  batterySoc?: number;
}

type NodeKey = 'solar' | 'grid' | 'inverter' | 'battery' | 'house';

// Canonical viewBox reserves clean label clearance inside bounds.
const CANVAS_W = 324;
const CANVAS_H = 312;

const NODES = {
  grid:     { x: 56,  y: 152, r: 21 },
  solar:    { x: 162, y: 68,  r: 19 },
  inverter: { x: 162, y: 152, r: 24 },
  battery:  { x: 162, y: 238, r: 19 },
  house:    { x: 268, y: 152, r: 21 },
};

const WIRE = {
  gridX1:   NODES.grid.x + NODES.grid.r + 2,
  gridX2:   NODES.inverter.x - NODES.inverter.r - 2,
  solarY1:  NODES.solar.y + NODES.solar.r + 2,
  solarY2:  NODES.inverter.y - NODES.inverter.r - 2,
  houseX1:  NODES.inverter.x + NODES.inverter.r + 2,
  houseX2:  NODES.house.x - NODES.house.r - 2,
  battY1:   NODES.inverter.y + NODES.inverter.r + 2,
  battY2:   NODES.battery.y - NODES.battery.r - 2,
};

const LABEL_BELOW = 28;
const LABEL_ABOVE = 56;
const LABEL_WIDTH = 94;

/** Maps live wattage to pulse speed (px/s) — gentle drift at low load, brisk at high power. */
function wattageSpeed(watts: number, baseSpeed: number): number {
  const abs = Math.abs(watts);
  if (abs <= 50) return baseSpeed * 0.55;
  if (abs >= 2500) return baseSpeed * 1.45;
  return baseSpeed * (0.65 + (abs / 2500) * 0.8);
}

function FlowPulsePair({
  color,
  x1,
  y1,
  x2,
  y2,
  speed,
  scale,
  active,
}: {
  color: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  speed: number;
  scale: number;
  active: boolean;
}) {
  const reducedMotion = useReducedMotion();
  const t = useSharedValue(0);
  const dist = Math.hypot(x2 - x1, y2 - y1);
  const duration = Math.max(650, (dist / Math.max(18, speed)) * 1000);

  useEffect(() => {
    cancelAnimation(t);
    if (!active || reducedMotion) {
      t.value = 0;
      return;
    }
    t.value = 0;
    t.value = withRepeat(
      withTiming(1, { duration, easing: Easing.linear }),
      -1,
      false,
    );
  }, [active, reducedMotion, duration, t]);

  const leadStyle = useAnimatedStyle(() => {
    const p = t.value;
    const opacity = p < 0.12 ? p / 0.12 : p > 0.88 ? (1 - p) / 0.12 : 1;
    return {
      opacity: active && !reducedMotion ? opacity : 0,
      transform: [
        { translateX: x1 + (x2 - x1) * p },
        { translateY: y1 + (y2 - y1) * p },
        { scale },
      ],
    };
  });

  const trailStyle = useAnimatedStyle(() => {
    const p = (t.value + 0.5) % 1;
    const opacity = p < 0.12 ? p / 0.12 : p > 0.88 ? (1 - p) / 0.12 : 0.82;
    return {
      opacity: active && !reducedMotion ? opacity : 0,
      transform: [
        { translateX: x1 + (x2 - x1) * p },
        { translateY: y1 + (y2 - y1) * p },
        { scale: scale * 0.82 },
      ],
    };
  });

  if (!active || reducedMotion) return null;

  return (
    <>
      <Animated.View style={[styles.flowDot, { backgroundColor: color }, leadStyle]} />
      <Animated.View style={[styles.flowDot, { backgroundColor: color }, trailStyle]} />
    </>
  );
}

function formatWatts(watts: number): string {
  const abs = Math.abs(watts);
  if (abs >= 1000) return `${(watts / 1000).toFixed(2)} kW`;
  return `${Math.round(watts)} W`;
}

export const PowerFlowDiagram = memo(function PowerFlowDiagram({
  gridOn,
  pvPower = 0,
  batteryStatus,
  batteryPower = 0,
  batteryBv = 0,
  usePower = 0,
  wirePower = 0,
  batterySoc = 0,
}: PowerFlowProps) {
  const { colors, motion } = useTheme();
  const { width: screenWidth } = useWindowDimensions();
  const isFocused = useIsFocused();
  const reducedMotion = useReducedMotion();
  const appState = useRef(AppState.currentState);
  const [appActive, setAppActive] = useState(appState.current === 'active');
  const [selectedNode, setSelectedNode] = useState<NodeKey | null>(null);
  const animated = isFocused && appActive;

  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      appState.current = state;
      setAppActive(state === 'active');
    });
    return () => sub.remove();
  }, []);

  const isDischarging = batteryStatus === 'DISCHARGE';
  const isCharging = batteryStatus === 'CHARGE';

  const gridColor = gridOn ? colors.success : colors.danger;
  const solarColor = pvPower > 0 ? colors.brand : colors.textDisabled;
  const batteryColor = isCharging
    ? colors.charge
    : isDischarging
      ? colors.discharge
      : batterySoc <= 20
        ? colors.danger
        : batterySoc <= 50
          ? colors.warning
          : colors.success;
  const loadColor = usePower > 0 ? colors.textPrimary : colors.textSecondary;

  // Responsive sizing: fit cleanly inside stage card padding on 320px–440px+ phones
  // and cap gracefully on foldables/tablets so the cross stays balanced.
  const availWidth = Math.max(screenWidth - 82, 200);
  const scale = Math.max(Math.min(availWidth / CANVAS_W, 1.12), 0.68);
  const scaledW = CANVAS_W * scale;
  const scaledH = CANVAS_H * scale;
  const labelW = Math.round(LABEL_WIDTH * Math.min(Math.max(scale, 0.78), 1));

  // Gentle breathing glow on solar node when actively generating
  const solarPulse = useSharedValue(1);
  useEffect(() => {
    cancelAnimation(solarPulse);
    if (pvPower > 0 && animated && !reducedMotion) {
      solarPulse.value = withRepeat(
        withSequence(
          withTiming(0.68, { duration: 1500, easing: Easing.inOut(Easing.ease) }),
          withTiming(1, { duration: 1500, easing: Easing.inOut(Easing.ease) }),
        ),
        -1,
        false,
      );
    } else {
      solarPulse.value = 1;
    }
  }, [pvPower, animated, reducedMotion, solarPulse]);

  const solarAnimStyle = useAnimatedStyle(() => ({
    opacity: solarPulse.value,
  }));

  const wireStroke = (active: boolean, color: string) =>
    active ? withAlpha(color, 34) : withAlpha(colors.textDisabled, 20);

  const px = (x: number) => x * scale;
  const labelTop = (n: { y: number }, below: boolean) =>
    (below ? n.y + LABEL_BELOW : n.y - LABEL_ABOVE) * scale;

  const handleSelectNode = (node: NodeKey) => {
    haptics.selection();
    setSelectedNode((prev) => (prev === node ? null : node));
  };

  const nodeDetail = (() => {
    switch (selectedNode) {
      case 'solar':
        return pvPower > 0
          ? `Solar array generating ${formatWatts(pvPower)}`
          : 'Solar array standing by (no sun)';
      case 'grid':
        if (!gridOn) return 'Utility grid offline — running on inverter backup';
        if (wirePower < 0) return `Exporting ${formatWatts(Math.abs(wirePower))} back to grid`;
        if (wirePower > 0) return `Importing ${formatWatts(wirePower)} from grid`;
        return 'Grid connected and standing by';
      case 'inverter':
        return `Hybrid inverter routing ${formatWatts(Math.max(pvPower, usePower))}`;
      case 'battery':
        if (isCharging) return `Charging at +${formatWatts(Math.abs(batteryPower))} (${batteryBv.toFixed(1)} V)`;
        if (isDischarging) return `Discharging ${formatWatts(Math.abs(batteryPower))} (${batteryBv.toFixed(1)} V)`;
        return `Battery idle at ${Math.round(batterySoc)}% (${batteryBv.toFixed(1)} V)`;
      case 'house':
        return usePower > 0
          ? `Home drawing ${formatWatts(usePower)} right now`
          : 'Home load idle (0 W)';
      default:
        return null;
    }
  })();

  const nodeRingFill = (node: NodeKey, tint: string) =>
    selectedNode === node ? withAlpha(tint, 20) : colors.surface2;

  return (
    <View style={styles.container}>
      <View style={[styles.canvas, { width: scaledW, height: scaledH }]}>
        <Svg
          key={gridOn ? 'grid-on' : 'grid-off'}
          width={scaledW}
          height={scaledH}
          viewBox={`0 0 ${CANVAS_W} ${CANVAS_H}`}
        >
          {/* Busbar tracks */}
          <Line
            x1={WIRE.gridX1}
            y1={NODES.grid.y}
            x2={WIRE.gridX2}
            y2={NODES.inverter.y}
            stroke={wireStroke(gridOn && wirePower !== 0, gridOn && wirePower > 0 ? colors.charge : gridColor)}
            strokeWidth={gridOn && wirePower !== 0 ? 3 : 2}
            strokeDasharray={gridOn ? undefined : '5,5'}
            strokeLinecap="round"
          />
          <Line
            x1={NODES.solar.x}
            y1={WIRE.solarY1}
            x2={NODES.inverter.x}
            y2={WIRE.solarY2}
            stroke={wireStroke(pvPower > 0, solarColor)}
            strokeWidth={pvPower > 0 ? 3 : 2}
            strokeDasharray={pvPower > 0 ? undefined : '5,5'}
            strokeLinecap="round"
          />
          <Line
            x1={WIRE.houseX1}
            y1={NODES.inverter.y}
            x2={WIRE.houseX2}
            y2={NODES.house.y}
            stroke={wireStroke(usePower > 0, colors.brand)}
            strokeWidth={usePower > 0 ? 3 : 2}
            strokeDasharray={usePower > 0 ? undefined : '5,5'}
            strokeLinecap="round"
          />
          <Line
            x1={NODES.inverter.x}
            y1={WIRE.battY1}
            x2={NODES.battery.x}
            y2={WIRE.battY2}
            stroke={wireStroke(isCharging || isDischarging, batteryColor)}
            strokeWidth={isCharging || isDischarging ? 3 : 2}
            strokeDasharray={isCharging || isDischarging ? undefined : '5,5'}
            strokeLinecap="round"
          />

          {/* Node rings */}
          <Circle
            cx={NODES.grid.x}
            cy={NODES.grid.y}
            r={NODES.grid.r}
            fill={nodeRingFill('grid', gridColor)}
            stroke={withAlpha(gridColor, selectedNode === 'grid' ? 35 : 22)}
            strokeWidth={selectedNode === 'grid' ? 8 : 6}
          />
          <Circle
            cx={NODES.grid.x}
            cy={NODES.grid.y}
            r={NODES.grid.r}
            fill={nodeRingFill('grid', gridColor)}
            stroke={gridColor}
            strokeWidth={2}
          />

          <Circle
            cx={NODES.solar.x}
            cy={NODES.solar.y}
            r={NODES.solar.r}
            fill={nodeRingFill('solar', solarColor)}
            stroke={withAlpha(solarColor, selectedNode === 'solar' ? 35 : 22)}
            strokeWidth={selectedNode === 'solar' ? 8 : 6}
          />
          <Circle
            cx={NODES.solar.x}
            cy={NODES.solar.y}
            r={NODES.solar.r}
            fill={nodeRingFill('solar', solarColor)}
            stroke={solarColor}
            strokeWidth={2}
          />

          <Circle
            cx={NODES.inverter.x}
            cy={NODES.inverter.y}
            r={NODES.inverter.r}
            fill={nodeRingFill('inverter', colors.brand)}
            stroke={withAlpha(colors.brand, selectedNode === 'inverter' ? 38 : 24)}
            strokeWidth={selectedNode === 'inverter' ? 9 : 7}
          />
          <Circle
            cx={NODES.inverter.x}
            cy={NODES.inverter.y}
            r={NODES.inverter.r}
            fill={nodeRingFill('inverter', colors.brand)}
            stroke={colors.brand}
            strokeWidth={2.4}
          />

          <Circle
            cx={NODES.battery.x}
            cy={NODES.battery.y}
            r={NODES.battery.r}
            fill={nodeRingFill('battery', batteryColor)}
            stroke={withAlpha(batteryColor, selectedNode === 'battery' ? 35 : 22)}
            strokeWidth={selectedNode === 'battery' ? 8 : 6}
          />
          <Circle
            cx={NODES.battery.x}
            cy={NODES.battery.y}
            r={NODES.battery.r}
            fill={nodeRingFill('battery', batteryColor)}
            stroke={batteryColor}
            strokeWidth={2}
          />

          <Circle
            cx={NODES.house.x}
            cy={NODES.house.y}
            r={NODES.house.r}
            fill={nodeRingFill('house', colors.brand)}
            stroke={withAlpha(usePower > 0 ? colors.brand : loadColor, selectedNode === 'house' ? 34 : 20)}
            strokeWidth={selectedNode === 'house' ? 8 : 6}
          />
          <Circle
            cx={NODES.house.x}
            cy={NODES.house.y}
            r={NODES.house.r}
            fill={nodeRingFill('house', colors.brand)}
            stroke={loadColor}
            strokeWidth={2}
          />
        </Svg>

        {/* Tappable custom SVG node icons */}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Grid node details"
          onPress={() => handleSelectNode('grid')}
          style={[
            styles.nodeHit,
            {
              left: px(NODES.grid.x) - 24,
              top: px(NODES.grid.y) - 24,
            },
          ]}
        >
          <GridPylonIcon size={22} color={gridColor} online={gridOn} />
        </Pressable>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Solar array details"
          onPress={() => handleSelectNode('solar')}
          style={[
            styles.nodeHit,
            {
              left: px(NODES.solar.x) - 24,
              top: px(NODES.solar.y) - 24,
            },
          ]}
        >
          <Animated.View style={solarAnimStyle}>
            <PvArrayIcon size={22} color={solarColor} active={pvPower > 0} />
          </Animated.View>
        </Pressable>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Inverter node details"
          onPress={() => handleSelectNode('inverter')}
          style={[
            styles.nodeHit,
            {
              left: px(NODES.inverter.x) - 26,
              top: px(NODES.inverter.y) - 26,
              width: 52,
              height: 52,
            },
          ]}
        >
          <InverterCoreIcon size={26} color={colors.brand} />
        </Pressable>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Battery node details"
          onPress={() => handleSelectNode('battery')}
          style={[
            styles.nodeHit,
            {
              left: px(NODES.battery.x) - 24,
              top: px(NODES.battery.y) - 24,
            },
          ]}
        >
          <LiveBatteryIcon size={22} color={batteryColor} soc={batterySoc} status={batteryStatus} />
        </Pressable>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Home load details"
          onPress={() => handleSelectNode('house')}
          style={[
            styles.nodeHit,
            {
              left: px(NODES.house.x) - 24,
              top: px(NODES.house.y) - 24,
            },
          ]}
        >
          <HomeLoadIcon
            size={22}
            color={loadColor}
            active={usePower > 0}
            windowColor={colors.brand}
          />
        </Pressable>

        {/* Node captions */}
        {(
          [
            {
              key: 'grid',
              n: NODES.grid,
              label: 'Grid',
              value: gridOn
                ? wirePower > 0
                  ? `+${Math.round(wirePower)}W`
                  : wirePower < 0
                    ? `−${Math.round(Math.abs(wirePower))}W`
                    : '0W'
                : 'Offline',
              below: true,
              valueColor: gridOn ? (wirePower > 0 ? colors.chargeText : colors.successText) : colors.dangerText,
            },
            {
              key: 'solar',
              n: NODES.solar,
              label: 'Solar',
              value: pvPower > 0 ? `${Math.round(pvPower)}W` : '0W',
              below: false,
              valueColor: pvPower > 0 ? colors.brandBright : colors.textDisabled,
            },
            {
              key: 'inverter',
              n: NODES.inverter,
              label: 'Inverter',
              value: null,
              below: true,
              valueColor: undefined,
            },
            {
              key: 'battery',
              n: NODES.battery,
              label: 'Battery',
              value: `${Math.round(batterySoc)}%`,
              below: true,
              valueColor: batteryColor,
            },
            {
              key: 'house',
              n: NODES.house,
              label: 'Load',
              value: `${Math.round(usePower)}W`,
              below: true,
              valueColor: colors.textSecondary,
            },
          ] as const
        ).map(({ key, n, label, value, below, valueColor }) => (
          <View
            key={key}
            pointerEvents="none"
            style={[
              styles.nodeLabel,
              {
                left: px(n.x),
                top: labelTop(n, below),
                width: labelW,
                transform: [{ translateX: -labelW / 2 }],
              },
            ]}
          >
            <Text style={[styles.nodeLabelTitle, { color: colors.textPrimary }]}>{label}</Text>
            {value ? (
              <Text style={[styles.nodeLabelValue, { color: valueColor ?? colors.textSecondary }]}>
                {value}
              </Text>
            ) : null}
          </View>
        ))}

        {/* Wattage-scaled Reanimated flow pulse pairs */}
        <FlowPulsePair
          color={colors.charge}
          active={animated && gridOn && wirePower > 0}
          scale={scale}
          x1={px(WIRE.gridX1)}
          y1={px(NODES.grid.y)}
          x2={px(WIRE.gridX2)}
          y2={px(NODES.inverter.y)}
          speed={wattageSpeed(wirePower, motion.flowSpeed) * scale}
        />
        <FlowPulsePair
          color={colors.success}
          active={animated && gridOn && wirePower < 0}
          scale={scale}
          x1={px(WIRE.gridX2)}
          y1={px(NODES.inverter.y)}
          x2={px(WIRE.gridX1)}
          y2={px(NODES.grid.y)}
          speed={wattageSpeed(wirePower, motion.flowSpeed) * scale}
        />
        <FlowPulsePair
          color={colors.brand}
          active={animated && pvPower > 0}
          scale={scale}
          x1={px(NODES.solar.x)}
          y1={px(WIRE.solarY1)}
          x2={px(NODES.inverter.x)}
          y2={px(WIRE.solarY2)}
          speed={wattageSpeed(pvPower, motion.flowSpeed) * scale}
        />
        <FlowPulsePair
          color={colors.brand}
          active={animated && usePower > 0}
          scale={scale}
          x1={px(WIRE.houseX1)}
          y1={px(NODES.inverter.y)}
          x2={px(WIRE.houseX2)}
          y2={px(NODES.house.y)}
          speed={wattageSpeed(usePower, motion.flowSpeed) * scale}
        />
        <FlowPulsePair
          color={colors.discharge}
          active={animated && isDischarging}
          scale={scale}
          x1={px(NODES.battery.x)}
          y1={px(WIRE.battY2)}
          x2={px(NODES.inverter.x)}
          y2={px(WIRE.battY1)}
          speed={wattageSpeed(batteryPower || 400, motion.flowSpeed) * scale}
        />
        <FlowPulsePair
          color={colors.charge}
          active={animated && isCharging}
          scale={scale}
          x1={px(NODES.inverter.x)}
          y1={px(WIRE.battY1)}
          x2={px(NODES.battery.x)}
          y2={px(WIRE.battY2)}
          speed={wattageSpeed(batteryPower || 400, motion.flowSpeed) * scale}
        />
      </View>

      {nodeDetail ? (
        <Animated.View
          entering={FadeIn.duration(160)}
          exiting={FadeOut.duration(120)}
          style={[
            styles.detailPill,
            { backgroundColor: colors.surface2, borderColor: colors.border },
          ]}
        >
          <Text style={[styles.detailText, { color: colors.textPrimary }]}>{nodeDetail}</Text>
        </Animated.View>
      ) : (
        <Text style={[styles.tapHint, { color: colors.textDisabled }]}>
          Tap any node for live details
        </Text>
      )}
    </View>
  );
});

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  canvas: {
    position: 'relative',
  },
  nodeHit: {
    position: 'absolute',
    width: 48,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 24,
  },
  nodeLabel: {
    position: 'absolute',
    alignItems: 'center',
  },
  nodeLabelTitle: {
    fontFamily: Typography.fontFamily.semiBold,
    fontSize: 11.5,
    textAlign: 'center',
  },
  nodeLabelValue: {
    fontFamily: Typography.fontFamily.monoMedium,
    fontSize: 10.5,
    fontVariant: ['tabular-nums'],
    marginTop: 1,
    textAlign: 'center',
  },
  flowDot: {
    position: 'absolute',
    width: 8,
    height: 8,
    borderRadius: 4,
    left: -4,
    top: -4,
  },
  detailPill: {
    marginTop: Spacing.sm,
    paddingHorizontal: Spacing.md,
    paddingVertical: 7,
    borderRadius: BorderRadius.full,
    borderWidth: 1,
  },
  detailText: {
    fontFamily: Typography.fontFamily.medium,
    fontSize: Typography.fontSize.xs,
    textAlign: 'center',
  },
  tapHint: {
    marginTop: Spacing.sm,
    fontFamily: Typography.fontFamily.regular,
    fontSize: 11.5,
  },
});

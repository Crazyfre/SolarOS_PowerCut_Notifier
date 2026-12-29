// SettingsScreen — Sidebar navigation with each section as its own dedicated page.
// - Phones (< 680px): Animated slide-out left sidebar drawer (Android Back closes drawer first)
// - Wide screens / foldables (>= 680px): Permanently docked left sidebar split view
// - Instant auto-save across every page (zero Save prompt, quiet Saving… / Saved header badge)
// - Home zone opens the full-screen Option B Studio Map (HomeZoneMapScreen)

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  AppState,
  BackHandler,
  KeyboardAvoidingView,
  Linking,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import Animated, {
  Easing,
  FadeIn,
  FadeOut,
  SlideInLeft,
  SlideOutLeft,
  withTiming,
} from 'react-native-reanimated';

const PAGE_EASING = Easing.bezier(0.22, 1, 0.36, 1);

function makeSectionEntering(direction: 1 | -1) {
  return () => {
    'worklet';
    return {
      initialValues: {
        opacity: 0,
        transform: [{ translateX: direction * 20 }],
      },
      animations: {
        opacity: withTiming(1, { duration: 210, easing: PAGE_EASING }),
        transform: [{ translateX: withTiming(0, { duration: 240, easing: PAGE_EASING }) }],
      },
    };
  };
}
import * as Notifications from 'expo-notifications';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useIsFocused, useNavigation } from '@react-navigation/native';
import { StackNavigationProp } from '@react-navigation/stack';
import {
  useTheme,
  useThemeControl,
  BorderRadius,
  PAGE_GUTTER,
  Spacing,
  Typography,
} from '../theme';
import { useApp } from '../context/AppContext';
import { StationService, SolarStation } from '../services/stationService';
import { DevOverridesStore } from '../storage/devOverridesStore';
import {
  ALARM_SOUND_OPTIONS,
  requestNotificationPermissions,
  sendTestNotification,
} from '../services/notifications';
import OutageAlarm from '../../modules/outage-alarm';
import { ForegroundServiceManager } from '../services/foregroundService';
import {
  AppSwitch,
  Badge,
  Button,
  Card,
  HeaderAction,
  HorizonAura,
  Input,
  RowDivider,
  ScreenHeader,
  SectionHeader,
  SegmentedControl,
  SettingRow,
  Sheet,
  SheetRowProps,
  StatusDot,
} from '../components/ui';
import {
  ArrowLeft,
  Battery,
  BatteryCharging,
  BellRing,
  Building2,
  Check,
  ChevronRight,
  CircleOff,
  CodeXml,
  House,
  LogOut,
  Map as MapIcon,
  MapPin,
  Menu,
  Moon,
  MoonStar,
  Pause,
  PlugZap,
  ShieldCheck,
  SlidersHorizontal,
  Smartphone,
  Sun,
  TriangleAlert,
  X,
  Zap,
} from '../components/icons';
import {
  getLocationPermissions,
  isGeofenceRegistered,
  requestBackgroundLocationPermission,
  requestForegroundLocationPermission,
} from '../services/geofenceService';
import { handleGeofenceTransition } from '../services/geofenceTasks';
import {
  DataSyncBudgetStore,
  isDataSyncBudgetEnforced,
  SELF_LIMIT_HOURS,
} from '../storage/dataSyncBudgetStore';
import { SettingsStore } from '../storage/settingsStore';
import { GeofenceStore } from '../storage/geofenceStore';
import { DEFAULT_KSEB_TARIFF } from '../services/tariff/ksebTariff';
import { AppLogger, type LogSummary } from '../services/appLogger';
import { DiagnosticLogsModal } from '../components/DiagnosticLogsModal';
import { haptics } from '../utils/haptics';
import type { MonitoringMode, TariffSlab, ThemeMode } from '../types/telemetry';

type RootStackParamList = {
  Dashboard: undefined;
  Settings: undefined;
  HomeZoneMap: undefined;
  About: undefined;
};

type NavigationProp = StackNavigationProp<RootStackParamList, 'Settings'>;

type SettingsPageId =
  | 'appearance'
  | 'alarms'
  | 'location'
  | 'system'
  | 'permissions'
  | 'developer'
  | 'account';

const THEME_OPTIONS: {
  id: ThemeMode;
  label: string;
  bg: string;
  accent: string;
  icon: 'system' | 'light' | 'dark' | 'amoled';
}[] = [
  { id: 'system', label: 'System', bg: '#E4EAF2', accent: '#D9820B', icon: 'system' },
  { id: 'light', label: 'Daylight', bg: '#F4F7FA', accent: '#D9820B', icon: 'light' },
  { id: 'dark', label: 'Twilight', bg: '#0E1420', accent: '#F7B033', icon: 'dark' },
  { id: 'amoled', label: 'AMOLED', bg: '#000000', accent: '#F7B033', icon: 'amoled' },
];

function formatRadius(meters: number): string {
  if (meters >= 1000) return `${(meters / 1000).toFixed(meters % 1000 === 0 ? 0 : 2)} km`;
  return `${meters} m`;
}

export function SettingsScreen() {
  const { settings, settingsLoaded, systemId, updateSettings, logout, refreshTelemetry } = useApp();
  const { colors, shadows } = useTheme();
  const { setPreviewMode } = useThemeControl();
  const { width: screenWidth } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<NavigationProp>();
  const isFocused = useIsFocused();

  const isWide = screenWidth >= 680;
  const [activePage, setActivePage] = useState<SettingsPageId>('appearance');
  const [pageDir, setPageDir] = useState<1 | -1>(1);
  const hasSwitchedPageRef = useRef(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const pageScrollRef = useRef<ScrollView>(null);

  // Auto-save status
  const [autoSaveState, setAutoSaveState] = useState<'idle' | 'saving' | 'saved' | 'invalid'>('idle');
  const [autoSaveNote, setAutoSaveNote] = useState<string | null>(null);
  const saveQueueRef = useRef<Promise<void>>(Promise.resolve());
  const mountedRef = useRef(true);
  const didMountRef = useRef(false);
  const savedFadeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [toneSheetVisible, setToneSheetVisible] = useState(false);
  const [logsModalVisible, setLogsModalVisible] = useState(false);
  const [logSummary, setLogSummary] = useState<LogSummary | null>(null);

  // Editable preferences state (synced from settings on mount)
  const initialThemeMode: ThemeMode = settings.themeMode ?? (settings.amoledTheme ? 'amoled' : 'system');
  const [themeMode, setThemeMode] = useState<ThemeMode>(initialThemeMode);
  const [quietHoursEnabled, setQuietHoursEnabled] = useState(settings.quietHoursEnabled ?? false);
  const [quietHoursStart, setQuietHoursStart] = useState(settings.quietHoursStart ?? '23:00');
  const [quietHoursEnd, setQuietHoursEnd] = useState(settings.quietHoursEnd ?? '07:00');

  const [useAlarmSound, setUseAlarmSound] = useState(settings.useAlarmSound);
  const [alarmDuration, setAlarmDuration] = useState(settings.alarmDurationSeconds);
  const [onlyAlarmNoPopup, setOnlyAlarmNoPopup] = useState(settings.onlyAlarmNoPopup);
  const [alarmSoundName, setAlarmSoundName] = useState(settings.alarmSoundName ?? 'alarm');

  const [alertOnPowerCut, setAlertOnPowerCut] = useState(settings.alertOnPowerCut);
  const [alertOnGridOffOnly, setAlertOnGridOffOnly] = useState(settings.alertOnGridOffOnly);
  const [alertOnBatteryDischarge, setAlertOnBatteryDischarge] = useState(settings.alertOnBatteryDischarge);
  const [alertOnOverSolarLoad, setAlertOnOverSolarLoad] = useState(settings.alertOnOverSolarLoad);
  const [alertOnBatteryPercent, setAlertOnBatteryPercent] = useState(settings.alertOnBatteryPercent);
  const [batteryWarningThreshold, setBatteryWarningThreshold] = useState(String(settings.batteryWarningThreshold));

  const [batteryCapacity, setBatteryCapacity] = useState(String(settings.batteryCapacity ?? 5.12));
  const [refreshInterval, setRefreshInterval] = useState(settings.refreshIntervalMinutes ?? 5);
  const [tariffDuty, setTariffDuty] = useState(String(settings.tariff?.electricityDutyPercent ?? 10));
  const [tariffAppc, setTariffAppc] = useState(String(settings.tariff?.appcRate ?? 3.15));
  const [tariffTelescopic, setTariffTelescopic] = useState<TariffSlab[]>(
    settings.tariff?.telescopicSlabs
      ? settings.tariff.telescopicSlabs.map((s) => ({ ...s }))
      : DEFAULT_KSEB_TARIFF.telescopicSlabs.map((s) => ({ ...s })),
  );
  const [foregroundServiceEnabled, setForegroundServiceEnabled] = useState(settings.foregroundServiceEnabled ?? false);
  const [monitoringMode, setMonitoringMode] = useState<MonitoringMode>(settings.monitoringMode ?? 'always');
  const [remotePollingEnabled, setRemotePollingEnabled] = useState(settings.remotePollingEnabled !== false);

  // Stations
  const [stations, setStations] = useState<SolarStation[]>([]);
  const [activeStationId, setActiveStationId] = useState<string | null>(settings.activeStationId ?? systemId);

  // Permissions & geofence live status
  const [hasNotificationPermission, setHasNotificationPermission] = useState<boolean | null | 'unavailable'>(null);
  const [isBatteryOptimizationBypassed, setIsBatteryOptimizationBypassed] = useState<boolean | null | 'unavailable'>(null);
  const [canScheduleExactAlarms, setCanScheduleExactAlarms] = useState<boolean | null | 'unavailable'>(null);
  const [locationPermissions, setLocationPermissions] = useState<{ foreground: boolean; background: boolean } | null | 'unavailable'>(null);
  const [geofenceRegistered, setGeofenceRegistered] = useState<boolean | null | 'unavailable'>(null);
  const [zoneStatus, setZoneStatus] = useState('Checking…');
  const [zoneLastEvent, setZoneLastEvent] = useState('');

  // Developer options
  const [devUnlocked, setDevUnlocked] = useState(false);
  const [devOverridesStatus, setDevOverridesStatus] = useState<'loading' | 'ready' | 'unavailable'>('loading');
  const [devOverridesEnabled, setDevOverridesEnabled] = useState(false);
  const [devGridRelayStatus, setDevGridRelayStatus] = useState<'on' | 'off'>('on');
  const [devBatteryStatus, setDevBatteryStatus] = useState<string>('CHARGE');
  const [devBatterySoc, setDevBatterySoc] = useState('100');
  const [devBatteryPower, setDevBatteryPower] = useState('0');
  const [devPvPower, setDevPvPower] = useState('0');
  const [devUsePower, setDevUsePower] = useState('0');
  const [devScheduledPowerCutSeconds, setDevScheduledPowerCutSeconds] = useState('0');
  const [devScheduledPowerOnSeconds, setDevScheduledPowerOnSeconds] = useState('0');
  const [devMockPositionLat, setDevMockPositionLat] = useState('');
  const [devMockPositionLng, setDevMockPositionLng] = useState('');
  const [devDirty, setDevDirty] = useState(false);

  const [fsState, setFsState] = useState('Unknown');
  const [fsLastResult, setFsLastResult] = useState('Unknown');
  const [fsLastPoll, setFsLastPoll] = useState('');
  const [fsNextPoll, setFsNextPoll] = useState('');
  const [diagMode, setDiagMode] = useState('—');
  const [diagBudget, setDiagBudget] = useState('—');
  const [diagFenceLatency, setDiagFenceLatency] = useState('—');

  // Keep Android Back closing the slide-out sidebar before leaving Settings
  useEffect(() => {
    if (!sidebarOpen || isWide) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      setSidebarOpen(false);
      return true;
    });
    return () => sub.remove();
  }, [sidebarOpen, isWide]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (savedFadeTimerRef.current) clearTimeout(savedFadeTimerRef.current);
      setPreviewMode(null);
    };
  }, [setPreviewMode]);

  // Wait for stack slide-in transition before firing async status reads so
  // the open animation stays smooth on the JS/UI thread.
  const [transitionReady, setTransitionReady] = useState(false);

  useEffect(() => {
    let done = false;
    const markReady = () => {
      if (done) return;
      done = true;
      setTransitionReady(true);
    };
    const unsub = navigation.addListener('transitionEnd', (e) => {
      if (!e.data.closing) markReady();
    });
    const fallback = setTimeout(markReady, 320);
    return () => {
      unsub();
      clearTimeout(fallback);
    };
  }, [navigation]);

  // Batch all async status reads into a single commit once the slide-in finishes
  // so Settings opens smoothly without cascading mid-transition re-renders.
  const loadSettingsMetaRef = useRef<() => Promise<void>>(async () => {});
  loadSettingsMetaRef.current = async () => {
    const [
      unlockedRes,
      geoRegRes,
      geoStateRes,
      geoEvRes,
      stationsRes,
      overridesRes,
      notifRes,
      locRes,
      logSummaryRes,
    ] = await Promise.allSettled([
      AsyncStorage.getItem('sg_dev_options_unlocked'),
      isGeofenceRegistered(),
      GeofenceStore.getState(),
      GeofenceStore.getLastEvent(),
      StationService.getStations(),
      DevOverridesStore.getOverrides(),
      Notifications.getPermissionsAsync(),
      getLocationPermissions(),
      ...(AppLogger.enabled ? [AppLogger.getSummary()] : []),
    ]);

    const unlocked = unlockedRes.status === 'fulfilled' && unlockedRes.value === 'true';
    let nextFsState = 'Waiting for Next Poll';
    let nextFsLastResult = 'Success';
    let nextFsLastPoll = 'Never';
    let nextFsNextPoll = 'Never';
    let nextDiagMode: string | null = null;
    let nextDiagBudget: string | null = null;
    let nextDiagLatency: string | null = null;

    if (unlocked) {
      const [fsStateRes, fsResultRes, lpRes, npRes, storedRes, latencyRes] = await Promise.allSettled([
        AsyncStorage.getItem('sg_fs_state'),
        AsyncStorage.getItem('sg_fs_last_result'),
        AsyncStorage.getItem('sg_fs_last_poll'),
        AsyncStorage.getItem('sg_fs_next_poll'),
        SettingsStore.loadSettings(),
        GeofenceStore.getTransitionLatency(),
      ]);
      if (fsStateRes.status === 'fulfilled' && fsStateRes.value) nextFsState = fsStateRes.value;
      if (fsResultRes.status === 'fulfilled' && fsResultRes.value) nextFsLastResult = fsResultRes.value;
      if (lpRes.status === 'fulfilled' && lpRes.value) {
        nextFsLastPoll = new Date(parseInt(lpRes.value, 10)).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
      }
      if (npRes.status === 'fulfilled' && npRes.value) {
        nextFsNextPoll = new Date(parseInt(npRes.value, 10)).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
      }
      if (storedRes.status === 'fulfilled') {
        const stored = storedRes.value;
        const geofenced = stored.monitoringMode === 'geofenced' && !!stored.homeZone;
        nextDiagMode = geofenced ? 'Geofenced (location FGS)' : 'Always (dataSync FGS)';
        if (!geofenced && isDataSyncBudgetEnforced()) {
          try {
            const [used, bState] = await Promise.all([
              DataSyncBudgetStore.getUsedHours(),
              DataSyncBudgetStore.getState(),
            ]);
            nextDiagBudget = bState.exhausted
              ? `Exhausted — remote (${used.toFixed(1)}h/${SELF_LIMIT_HOURS}h)`
              : `${used.toFixed(1)}h / ${SELF_LIMIT_HOURS}h used`;
          } catch {}
        } else {
          nextDiagBudget = geofenced ? 'N/A (location type)' : 'Not enforced (API < 35)';
        }
      }
      if (latencyRes.status === 'fulfilled') {
        const latency = latencyRes.value;
        nextDiagLatency = latency
          ? `${latency.kind} → ${latency.latencyMs}ms (${new Date(latency.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })})`
          : 'No transition yet';
      }
    }

    let batteryOk: boolean | 'unavailable' = 'unavailable';
    let exactOk: boolean | 'unavailable' = 'unavailable';
    try { batteryOk = Platform.OS === 'android' ? OutageAlarm.isIgnoringBatteryOptimizations() : true; } catch {}
    try { exactOk = Platform.OS === 'android' ? OutageAlarm.canScheduleExactAlarms() : true; } catch {}

    if (!mountedRef.current) return;

    setDevUnlocked(unlocked);
    if (unlocked) {
      setFsState(nextFsState);
      setFsLastResult(nextFsLastResult);
      setFsLastPoll(nextFsLastPoll);
      setFsNextPoll(nextFsNextPoll);
      if (nextDiagMode) setDiagMode(nextDiagMode);
      if (nextDiagBudget) setDiagBudget(nextDiagBudget);
      if (nextDiagLatency) setDiagFenceLatency(nextDiagLatency);
    }

    setMonitoringMode(settingsRef.current.monitoringMode ?? 'always');
    if (geoRegRes.status === 'fulfilled') setGeofenceRegistered(geoRegRes.value);
    if (geoStateRes.status === 'fulfilled') {
      const geo = geoStateRes.value;
      setZoneStatus(
        geo.inside === true ? 'Inside home zone' : geo.inside === false ? 'Outside home zone' : 'Waiting for first transition',
      );
    }
    if (geoEvRes.status === 'fulfilled') {
      const ev = geoEvRes.value;
      setZoneLastEvent(ev ? `Last ${ev.kind.toLowerCase()} at ${new Date(ev.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}` : '');
    }
    if (stationsRes.status === 'fulfilled') {
      const list = stationsRes.value;
      setStations(list);
      setActiveStationId((curr) => curr || list[0]?.id || null);
    }
    if (overridesRes.status === 'fulfilled') {
      const ov = overridesRes.value;
      setDevOverridesEnabled(ov.enabled);
      setDevGridRelayStatus(ov.gridRelayStatus ?? 'on');
      setDevBatteryStatus(ov.batteryStatus ?? 'CHARGE');
      setDevBatterySoc(String(ov.batterySoc ?? 100));
      setDevBatteryPower(String(ov.batteryPower ?? 0));
      setDevPvPower(String(ov.pvPower ?? 0));
      setDevUsePower(String(ov.usePower ?? 0));
      const now = Date.now();
      setDevScheduledPowerCutSeconds(ov.scheduledPowerCutTime && ov.scheduledPowerCutTime > now ? String(Math.round((ov.scheduledPowerCutTime - now) / 1000)) : '0');
      setDevScheduledPowerOnSeconds(ov.scheduledPowerOnTime && ov.scheduledPowerOnTime > now ? String(Math.round((ov.scheduledPowerOnTime - now) / 1000)) : '0');
      if (ov.mockPosition) {
        setDevMockPositionLat(String(ov.mockPosition.lat));
        setDevMockPositionLng(String(ov.mockPosition.lng));
      }
      setDevOverridesStatus('ready');
    } else {
      setDevOverridesStatus('unavailable');
    }
    setHasNotificationPermission(notifRes.status === 'fulfilled' ? notifRes.value.status === 'granted' : 'unavailable');
    setIsBatteryOptimizationBypassed(batteryOk);
    setCanScheduleExactAlarms(exactOk);
    setLocationPermissions(locRes.status === 'fulfilled' ? locRes.value : 'unavailable');
    if (logSummaryRes && logSummaryRes.status === 'fulfilled') {
      setLogSummary(logSummaryRes.value as LogSummary);
    }
  };

  useEffect(() => {
    if (!isFocused || !transitionReady) return;
    loadSettingsMetaRef.current().catch(() => {});
  }, [isFocused, transitionReady, settings.monitoringMode, settings.homeZone]);

  useEffect(() => {
    if (!transitionReady) return;
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') loadSettingsMetaRef.current().catch(() => {});
    });
    return () => { sub.remove(); };
  }, [transitionReady]);

  // Instant Auto-Save Engine (zero Save prompt!)
  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const stationsRef = useRef(stations);
  stationsRef.current = stations;
  const devStatusRef = useRef(devOverridesStatus);
  devStatusRef.current = devOverridesStatus;

  const autoSaveSignature = useMemo(
    () =>
      JSON.stringify({
        themeMode,
        quietHoursEnabled,
        quietHoursStart,
        quietHoursEnd,
        useAlarmSound,
        alarmDuration,
        onlyAlarmNoPopup,
        alarmSoundName,
        alertOnPowerCut,
        alertOnGridOffOnly,
        alertOnBatteryDischarge,
        alertOnOverSolarLoad,
        alertOnBatteryPercent,
        batteryWarningThreshold,
        batteryCapacity,
        refreshInterval,
        tariffDuty,
        tariffAppc,
        tariffTelescopic,
        foregroundServiceEnabled,
        monitoringMode,
        remotePollingEnabled,
        activeStationId,
        devDirty,
        devOverridesEnabled,
        devGridRelayStatus,
        devBatteryStatus,
        devBatterySoc,
        devBatteryPower,
        devPvPower,
        devUsePower,
        devScheduledPowerCutSeconds,
        devScheduledPowerOnSeconds,
        devMockPositionLat,
        devMockPositionLng,
      }),
    [
      themeMode,
      quietHoursEnabled,
      quietHoursStart,
      quietHoursEnd,
      useAlarmSound,
      alarmDuration,
      onlyAlarmNoPopup,
      alarmSoundName,
      alertOnPowerCut,
      alertOnGridOffOnly,
      alertOnBatteryDischarge,
      alertOnOverSolarLoad,
      alertOnBatteryPercent,
      batteryWarningThreshold,
      batteryCapacity,
      refreshInterval,
      tariffDuty,
      tariffAppc,
      tariffTelescopic,
      foregroundServiceEnabled,
      monitoringMode,
      remotePollingEnabled,
      activeStationId,
      devDirty,
      devOverridesEnabled,
      devGridRelayStatus,
      devBatteryStatus,
      devBatterySoc,
      devBatteryPower,
      devPvPower,
      devUsePower,
      devScheduledPowerCutSeconds,
      devScheduledPowerOnSeconds,
      devMockPositionLat,
      devMockPositionLng,
    ],
  );

  useEffect(() => {
    if (!settingsLoaded) return;
    if (!didMountRef.current) {
      didMountRef.current = true;
      return;
    }

    const runSave = () => {
      if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(quietHoursStart) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(quietHoursEnd)) {
        setAutoSaveState('invalid'); setAutoSaveNote('Quiet hours need HH:MM'); return;
      }
      const thresholdNum = parseInt(batteryWarningThreshold, 10);
      if (isNaN(thresholdNum) || thresholdNum < 10 || thresholdNum > 50) {
        setAutoSaveState('invalid'); setAutoSaveNote('Threshold must be 10–50%'); return;
      }
      const capacityNum = parseFloat(batteryCapacity);
      if (!Number.isFinite(capacityNum) || capacityNum <= 0) {
        setAutoSaveState('invalid'); setAutoSaveNote('Capacity must be > 0 kWh'); return;
      }
      const dutyNum = parseFloat(tariffDuty);
      if (isNaN(dutyNum) || dutyNum < 0 || dutyNum > 50) {
        setAutoSaveState('invalid'); setAutoSaveNote('Duty must be 0–50%'); return;
      }
      const appcNum = parseFloat(tariffAppc);
      if (isNaN(appcNum) || appcNum < 0 || appcNum > 20) {
        setAutoSaveState('invalid'); setAutoSaveNote('APPC must be ₹0–20'); return;
      }
      if (tariffTelescopic.some((s) => isNaN(s.rate) || s.rate < 0)) {
        setAutoSaveState('invalid'); setAutoSaveNote('Slab rates must be ≥ 0'); return;
      }

      const prev = settingsRef.current;
      // Preserve homeZone managed by HomeZoneMapScreen
      const effectiveMode: MonitoringMode =
        monitoringMode === 'geofenced' && !prev.homeZone ? 'always' : monitoringMode;
      const shouldRefresh =
        activeStationId !== prev.activeStationId ||
        effectiveMode !== prev.monitoringMode ||
        devDirty;

      const updated = {
        ...prev,
        alarmDurationSeconds: alarmDuration,
        useAlarmSound,
        onlyAlarmNoPopup,
        alarmSoundName,
        alertOnPowerCut,
        alertOnGridOffOnly,
        alertOnBatteryDischarge,
        alertOnOverSolarLoad,
        alertOnBatteryPercent,
        batteryWarningThreshold: thresholdNum,
        batteryCapacity: capacityNum,
        activeStationId,
        refreshIntervalMinutes: refreshInterval,
        quietHoursStart,
        quietHoursEnd,
        quietHoursEnabled,
        amoledTheme: themeMode === 'amoled',
        themeMode,
        foregroundServiceEnabled,
        monitoringMode: effectiveMode,
        remotePollingEnabled,
        tariff: {
          ...(prev.tariff ?? DEFAULT_KSEB_TARIFF),
          telescopicSlabs: tariffTelescopic.map((s) => ({ ...s })),
          electricityDutyPercent: dutyNum,
          appcRate: appcNum,
        },
      };

      setAutoSaveState('saving');
      setAutoSaveNote(null);

      saveQueueRef.current = saveQueueRef.current
        .catch(() => {})
        .then(async () => {
          if (activeStationId && activeStationId !== prev.activeStationId) {
            const st = stationsRef.current.find((s) => s.id === activeStationId);
            if (st) await StationService.setActiveStation(st);
          }

          if (devStatusRef.current === 'ready' && devDirty) {
            const socVal = parseInt(devBatterySoc, 10);
            const powerVal = parseInt(devBatteryPower, 10);
            const pvVal = parseInt(devPvPower, 10);
            const useVal = parseInt(devUsePower, 10);
            const cutSecs = parseInt(devScheduledPowerCutSeconds, 10);
            const onSecs = parseInt(devScheduledPowerOnSeconds, 10);
            const now = Date.now();
            const mockLat = parseFloat(devMockPositionLat);
            const mockLng = parseFloat(devMockPositionLng);
            const hasMockPos =
              devMockPositionLat.trim() !== '' &&
              devMockPositionLng.trim() !== '' &&
              !isNaN(mockLat) && Math.abs(mockLat) <= 90 &&
              !isNaN(mockLng) && Math.abs(mockLng) <= 180;

            await DevOverridesStore.saveOverrides({
              enabled: devOverridesEnabled,
              gridRelayStatus: devGridRelayStatus,
              batterySoc: isNaN(socVal) ? 100 : socVal,
              batteryStatus: devBatteryStatus,
              batteryPower: isNaN(powerVal) ? 0 : powerVal,
              pvPower: isNaN(pvVal) ? 0 : pvVal,
              usePower: isNaN(useVal) ? 0 : useVal,
              scheduledPowerCutTime: !isNaN(cutSecs) && cutSecs > 0 ? now + cutSecs * 1000 : undefined,
              scheduledPowerOnTime: !isNaN(onSecs) && onSecs > 0 ? now + onSecs * 1000 : undefined,
              mockPosition: hasMockPos ? { lat: mockLat, lng: mockLng } : undefined,
            });
            if (mountedRef.current) setDevDirty(false);
          }

          await updateSettings(updated);
          if (mountedRef.current) setPreviewMode(null);

          if (shouldRefresh) refreshTelemetry().catch(() => {});

          if (mountedRef.current) {
            setAutoSaveState('saved');
            if (savedFadeTimerRef.current) clearTimeout(savedFadeTimerRef.current);
            savedFadeTimerRef.current = setTimeout(() => {
              if (mountedRef.current) setAutoSaveState('idle');
            }, 1400);
          }
        })
        .catch((err) => {
          if (mountedRef.current) {
            setAutoSaveState('invalid');
            setAutoSaveNote(err instanceof Error ? err.message : 'Save failed');
          }
        });
    };

    const timer = setTimeout(runSave, 240);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoSaveSignature, settingsLoaded]);

  const handleSelectTheme = (mode: ThemeMode) => {
    haptics.selection();
    setThemeMode(mode);
    setPreviewMode(mode);
  };

  const updateTariffSlab = (index: number, text: string) => {
    const rate = parseFloat(text);
    setTariffTelescopic((prev) =>
      prev.map((s, i) => (i === index ? { ...s, rate: isNaN(rate) || rate < 0 ? s.rate : rate } : s)),
    );
  };

  const handleLogout = () => {
    Alert.alert('Sign out', 'Sign out of SolarGuard on this device?', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Sign out', style: 'destructive', onPress: async () => { await logout(); } },
    ]);
  };

  const handleMonitoringModeChange = (mode: MonitoringMode) => {
    if (mode === 'geofenced' && !settings.homeZone) {
      haptics.light();
      navigation.navigate('HomeZoneMap');
      return;
    }
    setMonitoringMode(mode);
  };

  // Dynamic summaries shown right inside the Sidebar
  const activeFiltersCount = [
    alertOnPowerCut,
    alertOnGridOffOnly,
    alertOnBatteryDischarge,
    alertOnOverSolarLoad,
    alertOnBatteryPercent,
  ].filter(Boolean).length;
  const permsGrantedCount = [
    hasNotificationPermission === true,
    isBatteryOptimizationBypassed === true,
    canScheduleExactAlarms === true,
  ].filter(Boolean).length;
  const currentToneName = ALARM_SOUND_OPTIONS.find((o) => o.id === alarmSoundName)?.name ?? 'Alarm';
  const currentThemeLabel = THEME_OPTIONS.find((t) => t.id === themeMode)?.label ?? 'System';

  const showSidebar = isWide || sidebarOpen;

  const PAGE_ORDER: SettingsPageId[] = [
    'appearance',
    'alarms',
    'location',
    'system',
    'permissions',
    ...(devUnlocked ? (['developer'] as SettingsPageId[]) : []),
    'account',
  ];

  const PAGE_TITLES: Record<SettingsPageId, string> = {
    appearance: 'Appearance',
    alarms: 'Alarms & alerts',
    location: 'Location & fence',
    system: 'System & tariff',
    permissions: 'Permissions',
    developer: 'Developer tools',
    account: 'About & account',
  };

  const navItems: {
    id: SettingsPageId;
    title: string;
    subtitle: string;
    icon: React.ReactNode;
    toneBg: string;
  }[] = showSidebar
    ? [
        {
          id: 'appearance',
          title: 'Appearance',
          subtitle: `${currentThemeLabel}${quietHoursEnabled ? ' · Quiet hrs' : ''}`,
          icon: <Sun size={16} color={colors.brand} strokeWidth={2} />,
          toneBg: colors.brandFill,
        },
        {
          id: 'alarms',
          title: 'Alarms & alerts',
          subtitle: `${alarmDuration}s · ${activeFiltersCount} triggers`,
          icon: <BellRing size={16} color={colors.warning} strokeWidth={2} />,
          toneBg: colors.warningFill,
        },
        {
          id: 'location',
          title: 'Location & fence',
          subtitle: settings.homeZone
            ? `${monitoringMode === 'geofenced' ? 'Geofenced' : 'Always'} · ${formatRadius(settings.homeZone.radiusMeters)}`
            : 'Always monitor',
          icon: <MapPin size={16} color={colors.success} strokeWidth={2} />,
          toneBg: colors.successFill,
        },
        {
          id: 'system',
          title: 'System & tariff',
          subtitle: `${batteryCapacity} kWh · ${refreshInterval}m poll`,
          icon: <SlidersHorizontal size={16} color={colors.info} strokeWidth={2} />,
          toneBg: colors.infoFill,
        },
        {
          id: 'permissions',
          title: 'Permissions',
          subtitle: `${permsGrantedCount} of 3 essential`,
          icon: <ShieldCheck size={16} color={colors.success} strokeWidth={2} />,
          toneBg: colors.successFill,
        },
        ...(devUnlocked
          ? [
              {
                id: 'developer' as const,
                title: 'Developer tools',
                subtitle: devOverridesEnabled ? 'Simulation ON' : 'Diagnostics & sim',
                icon: <CodeXml size={16} color={colors.danger} strokeWidth={2} />,
                toneBg: colors.dangerFill,
              },
            ]
          : []),
        {
          id: 'account',
          title: 'About & account',
          subtitle: 'Version & sign out',
          icon: <House size={16} color={colors.textPrimary} strokeWidth={1.9} />,
          toneBg: colors.surface2,
        },
      ]
    : [];

  const activeTitle = PAGE_TITLES[activePage] ?? 'Settings';

  const toneSheetRows: SheetRowProps[] = toneSheetVisible
    ? ALARM_SOUND_OPTIONS.map((opt) => ({
        id: opt.id,
        title: opt.name,
        selected: opt.id === alarmSoundName,
        icon: <BellRing size={17} color={opt.id === alarmSoundName ? colors.brand : colors.textSecondary} strokeWidth={1.85} />,
        onPress: () => {
          haptics.selection();
          setAlarmSoundName(opt.id as typeof alarmSoundName);
          setToneSheetVisible(false);
        },
      }))
    : [];

  const selectPage = (id: SettingsPageId) => {
    haptics.selection();
    if (id !== activePage) {
      hasSwitchedPageRef.current = true;
      const prevIdx = PAGE_ORDER.indexOf(activePage);
      const nextIdx = PAGE_ORDER.indexOf(id);
      setPageDir(nextIdx >= prevIdx ? 1 : -1);
      setActivePage(id);
      pageScrollRef.current?.scrollTo({ y: 0, animated: false });
    }
    if (!isWide) setSidebarOpen(false);
  };

  const stationIcon = (name: string) => {
    if (name.includes('Home')) return <House size={15} color={colors.textSecondary} strokeWidth={1.85} />;
    if (name.includes('Office')) return <Building2 size={15} color={colors.textSecondary} strokeWidth={1.85} />;
    return <Zap size={15} color={colors.textSecondary} strokeWidth={1.85} />;
  };

  // ─── Sidebar Menu Content (shared between Drawer & Docked split view) ──────
  const renderSidebarContent = () => (
    <View style={[styles.sidebarInner, { paddingTop: isWide ? Spacing.base : Math.max(insets.top, 16) + 8, paddingBottom: Math.max(insets.bottom, 16) + 8 }]}>
      <View style={styles.sidebarHead}>
        <Text style={[styles.sidebarTitle, { color: colors.textPrimary }]}>Settings</Text>
        {!isWide ? (
          <Pressable
            onPress={() => setSidebarOpen(false)}
            hitSlop={10}
            accessibilityRole="button"
            accessibilityLabel="Close menu"
            style={[styles.sidebarClose, { backgroundColor: colors.surface2 }]}
          >
            <X size={17} color={colors.textPrimary} strokeWidth={2} />
          </Pressable>
        ) : null}
      </View>

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.sidebarList}>
        {navItems.map((item) => {
          const active = activePage === item.id;
          return (
            <Pressable
              key={item.id}
              onPress={() => selectPage(item.id)}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              style={[
                styles.navItem,
                {
                  backgroundColor: active ? colors.brandFill : 'transparent',
                  borderColor: active ? colors.brandBorder : 'transparent',
                },
              ]}
            >
              <View style={[styles.navIcon, { backgroundColor: active ? colors.surface1 : item.toneBg }]}>
                {item.icon}
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text
                  style={[
                    styles.navTitle,
                    { color: active ? colors.textPrimary : colors.textSecondary },
                    active && styles.navTitleActive,
                  ]}
                  numberOfLines={1}
                >
                  {item.title}
                </Text>
                <Text style={[styles.navSub, { color: colors.textDisabled }]} numberOfLines={1}>
                  {item.subtitle}
                </Text>
              </View>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );

  // ─── Dedicated Section Pages ───────────────────────────────────────────────
  const renderPageBody = () => {
    switch (activePage) {
      case 'appearance':
        return (
          <>
            <SectionHeader title="Theme" />
            <Card>
              <View style={styles.themeGrid}>
                {THEME_OPTIONS.map((opt) => {
                  const selected = themeMode === opt.id;
                  return (
                    <Pressable
                      key={opt.id}
                      onPress={() => handleSelectTheme(opt.id)}
                      accessibilityRole="radio"
                      accessibilityState={{ selected }}
                      accessibilityLabel={`${opt.label} theme`}
                      style={[
                        styles.themeCard,
                        {
                          backgroundColor: colors.surface2,
                          borderColor: selected ? colors.brand : colors.border,
                          borderWidth: selected ? 1.8 : 1,
                        },
                      ]}
                    >
                      <View style={[styles.themeSwatch, { backgroundColor: opt.bg, borderColor: colors.border }]}>
                        {opt.icon === 'system' ? (
                          <>
                            <View style={styles.swatchSplitRight} />
                            <Smartphone size={14} color={opt.accent} strokeWidth={2} />
                          </>
                        ) : opt.icon === 'light' ? (
                          <Sun size={15} color={opt.accent} strokeWidth={2} />
                        ) : opt.icon === 'dark' ? (
                          <MoonStar size={15} color={opt.accent} strokeWidth={2} />
                        ) : (
                          <Moon size={15} color={opt.accent} strokeWidth={2} />
                        )}
                        {selected ? (
                          <View style={[styles.themeCheck, { backgroundColor: colors.brand }]}>
                            <Check size={9} color={colors.textInverse} strokeWidth={3} />
                          </View>
                        ) : null}
                      </View>
                      <Text
                        style={[styles.themeLabel, { color: selected ? colors.textPrimary : colors.textSecondary }]}
                        numberOfLines={1}
                        adjustsFontSizeToFit
                        minimumFontScale={0.78}
                      >
                        {opt.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </Card>

            <SectionHeader title="Quiet hours" />
            <Card>
              <SettingRow title="Enable quiet hours" subtitle="Mute alarm audio during set hours">
                <AppSwitch value={quietHoursEnabled} onValueChange={setQuietHoursEnabled} accessibilityLabel="Quiet hours" />
              </SettingRow>
              {quietHoursEnabled ? (
                <>
                  <RowDivider />
                  <View style={styles.inputPair}>
                    <Input label="Start (HH:MM)" value={quietHoursStart} onChangeText={setQuietHoursStart} placeholder="23:00" maxLength={5} style={{ flex: 1 }} />
                    <Input label="End (HH:MM)" value={quietHoursEnd} onChangeText={setQuietHoursEnd} placeholder="07:00" maxLength={5} style={{ flex: 1 }} />
                  </View>
                </>
              ) : null}
            </Card>
          </>
        );

      case 'alarms':
        return (
          <>
            <SectionHeader title="Siren behavior" />
            <Card>
              <SettingRow title="Custom alarm siren" subtitle="Play high-clarity outage siren">
                <AppSwitch value={useAlarmSound} onValueChange={setUseAlarmSound} accessibilityLabel="Custom alarm siren" />
              </SettingRow>
              <RowDivider />
              <SettingRow title="Audio only (no banner)" subtitle="Play sound without a popup banner">
                <AppSwitch value={onlyAlarmNoPopup} onValueChange={setOnlyAlarmNoPopup} accessibilityLabel="Only alarm no popup" />
              </SettingRow>
              <RowDivider />
              <SettingRow title="Ring duration">
                <Text style={[styles.inlineValue, { color: colors.brandBright }]}>{alarmDuration}s</Text>
              </SettingRow>
              <SegmentedControl options={[5, 10, 15, 30].map((s) => ({ value: s, label: `${s}s` }))} value={alarmDuration} onChange={setAlarmDuration} />
              {useAlarmSound ? (
                <>
                  <RowDivider />
                  <Pressable onPress={() => { haptics.light(); setToneSheetVisible(true); }} style={styles.rowButton}>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.rowBtnTitle, { color: colors.textPrimary }]}>Alarm tone</Text>
                      <Text style={[styles.rowBtnSub, { color: colors.textSecondary }]}>{currentToneName}</Text>
                    </View>
                    <ChevronRight size={17} color={colors.textSecondary} strokeWidth={1.85} />
                  </Pressable>
                </>
              ) : null}
            </Card>

            <SectionHeader title="Alert triggers" />
            <Card>
              <SettingRow title="Grid outages & restores" subtitle="Alert on every power cut">
                <AppSwitch value={alertOnPowerCut} onValueChange={setAlertOnPowerCut} accessibilityLabel="Grid outage alerts" />
              </SettingRow>
              <RowDivider />
              <SettingRow title="Grid off only" subtitle="Skip the restoration chime">
                <AppSwitch value={alertOnGridOffOnly} onValueChange={setAlertOnGridOffOnly} accessibilityLabel="Grid off only" />
              </SettingRow>
              <RowDivider />
              <SettingRow title="Battery discharging" subtitle="Alert when using battery on grid">
                <AppSwitch value={alertOnBatteryDischarge} onValueChange={setAlertOnBatteryDischarge} accessibilityLabel="Battery discharging alerts" />
              </SettingRow>
              <RowDivider />
              <SettingRow title="Load exceeds solar" subtitle="Alert when drawing grid or battery">
                <AppSwitch value={alertOnOverSolarLoad} onValueChange={setAlertOnOverSolarLoad} accessibilityLabel="Load exceeds solar alerts" />
              </SettingRow>
              <RowDivider />
              <SettingRow title="Low battery warning" subtitle="Alert when reserve drops below %">
                <AppSwitch value={alertOnBatteryPercent} onValueChange={setAlertOnBatteryPercent} accessibilityLabel="Battery warning threshold alerts" />
              </SettingRow>
              {alertOnBatteryPercent ? (
                <View style={styles.thresholdRow}>
                  <Text style={[styles.thresholdLabel, { color: colors.textSecondary }]}>Trigger threshold</Text>
                  <Input value={batteryWarningThreshold} onChangeText={setBatteryWarningThreshold} keyboardType="numeric" maxLength={2} unit="%" compactWidth={88} />
                </View>
              ) : null}
            </Card>
          </>
        );

      case 'location':
        return (
          <>
            <SectionHeader title="Monitoring mode" />
            <Card>
              <SettingRow
                title="Active mode"
                subtitle={
                  monitoringMode === 'geofenced'
                    ? remotePollingEnabled
                      ? 'Siren pauses outside your circle; silent checks continue'
                      : 'Everything pauses outside your circle until you return'
                    : 'Monitor continuously regardless of location'
                }
              />
              <SegmentedControl
                options={[
                  { value: 'always' as MonitoringMode, label: 'Always' },
                  { value: 'geofenced' as MonitoringMode, label: 'Geofenced' },
                ]}
                value={monitoringMode}
                onChange={handleMonitoringModeChange}
              />
            </Card>

            <SectionHeader
              title="Home zone map"
              right={
                settings.homeZone ? (
                  <Badge
                    label={geofenceRegistered === true ? 'Armed' : geofenceRegistered === false ? 'Idle' : 'Checking'}
                    tone={geofenceRegistered === true ? 'success' : 'neutral'}
                  />
                ) : undefined
              }
            />
            <Card>
              <Pressable
                onPress={() => {
                  haptics.light();
                  navigation.navigate('HomeZoneMap');
                }}
                accessibilityRole="button"
                accessibilityLabel="Open home zone map"
                style={styles.mapLaunchRow}
              >
                <View style={[styles.mapLaunchIcon, { backgroundColor: colors.successFill, borderColor: colors.successBorder }]}>
                  <MapIcon size={22} color={colors.success} strokeWidth={1.85} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.mapLaunchTitle, { color: colors.textPrimary }]}>
                    {settings.homeZone ? 'Edit home zone on map' : 'Set home zone on map'}
                  </Text>
                  <Text style={[styles.mapLaunchSub, { color: colors.textSecondary }]}>
                    {settings.homeZone
                      ? `${formatRadius(settings.homeZone.radiusMeters)} radius · ${zoneStatus}`
                      : 'Pan the pin over your home and pick a radius'}
                  </Text>
                  {zoneLastEvent ? (
                    <Text style={[styles.mapLaunchHint, { color: colors.textDisabled }]}>{zoneLastEvent}</Text>
                  ) : null}
                </View>
                <ChevronRight size={18} color={colors.textSecondary} strokeWidth={1.85} />
              </Pressable>
            </Card>

            <SectionHeader title="Away & background" />
            <Card>
              <SettingRow
                title="Polling always on"
                subtitle={
                  remotePollingEnabled
                    ? 'Keep checking every ~15m when outside (silent notifications, no siren)'
                    : 'Pause all polling & alerts outside your zone until you return'
                }
              >
                <AppSwitch
                  value={remotePollingEnabled}
                  onValueChange={setRemotePollingEnabled}
                  accessibilityLabel="Polling always on"
                />
              </SettingRow>
              <RowDivider />
              <SettingRow
                title="Persistent status notification"
                subtitle={`Keeps background polling alive (every ${refreshInterval}m)`}
              >
                <AppSwitch value={foregroundServiceEnabled} onValueChange={setForegroundServiceEnabled} accessibilityLabel="Foreground monitoring service" />
              </SettingRow>
            </Card>
          </>
        );

      case 'system':
        return (
          <>
            {stations.length > 0 ? (
              <>
                <SectionHeader title="Active station" />
                <Card>
                  <View style={styles.stationList}>
                    {stations.map((st) => {
                      const active = activeStationId === st.id;
                      return (
                        <Pressable
                          key={st.id}
                          onPress={() => { haptics.selection(); setActiveStationId(st.id); }}
                          accessibilityRole="radio"
                          accessibilityState={{ selected: active }}
                          style={[
                            styles.stationChip,
                            {
                              backgroundColor: active ? colors.brand : colors.surface2,
                              borderColor: active ? colors.brand : colors.border,
                            },
                          ]}
                        >
                          {stationIcon(st.name)}
                          <Text style={[styles.stationChipText, { color: active ? colors.textInverse : colors.textPrimary }]} numberOfLines={1}>
                            {st.name}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </Card>
              </>
            ) : null}

            <SectionHeader title="Battery & polling" />
            <Card>
              <SettingRow title="Battery capacity" subtitle="Installed usable storage">
                <Input value={batteryCapacity} onChangeText={setBatteryCapacity} keyboardType="numeric" placeholder="5.12" unit="kWh" compactWidth={104} />
              </SettingRow>
              <RowDivider />
              <SettingRow title="Refresh interval" subtitle="Background polling cadence" />
              <SegmentedControl options={[1, 5, 15, 30].map((m) => ({ value: m, label: `${m}m` }))} value={refreshInterval} onChange={setRefreshInterval} />
            </Card>

            <SectionHeader title="KSEB tariff slabs" />
            <Card>
              <View style={styles.slabList}>
                {tariffTelescopic.map((slab, i) => (
                  <View key={i} style={styles.slabRow}>
                    <Text style={[styles.slabLabel, { color: colors.textSecondary }]}>
                      {i === 0 ? '1' : `${tariffTelescopic[i - 1].upTo + 1}`}–{slab.upTo} units
                    </Text>
                    <Input value={String(slab.rate)} onChangeText={(t) => updateTariffSlab(i, t)} keyboardType="numeric" unit="₹/u" compactWidth={108} />
                  </View>
                ))}
                <RowDivider />
                <View style={styles.slabRow}>
                  <Text style={[styles.slabLabel, { color: colors.textSecondary }]}>Electricity duty</Text>
                  <Input value={tariffDuty} onChangeText={setTariffDuty} keyboardType="numeric" unit="%" compactWidth={92} />
                </View>
                <View style={styles.slabRow}>
                  <Text style={[styles.slabLabel, { color: colors.textSecondary }]}>APPC settlement</Text>
                  <Input value={tariffAppc} onChangeText={setTariffAppc} keyboardType="numeric" unit="₹/u" compactWidth={108} />
                </View>
                <Text style={[styles.hintText, { color: colors.textDisabled }]}>
                  Follows KSERC 2025–2027 domestic slabs. Changes apply immediately to Energy savings.
                </Text>
              </View>
            </Card>
          </>
        );

      case 'permissions':
        return (
          <>
            <SectionHeader title="Device permissions" />
            <Card>
              <SettingRow title="Notifications & sirens" subtitle={hasNotificationPermission === true ? 'Granted' : 'Required for outage banners and sirens'}>
                {hasNotificationPermission === true ? (
                  <Badge label="Granted" tone="success" />
                ) : hasNotificationPermission === null || hasNotificationPermission === 'unavailable' ? (
                  <Badge label={hasNotificationPermission === null ? 'Checking' : 'Unavailable'} />
                ) : (
                  <Button
                    label="Enable"
                    size="sm"
                    onPress={async () => {
                      const ok = await requestNotificationPermissions();
                      setHasNotificationPermission(ok);
                      if (ok) haptics.success();
                    }}
                  />
                )}
              </SettingRow>
              <RowDivider />
              <SettingRow title="Battery optimization bypass" subtitle={isBatteryOptimizationBypassed === true ? 'Unrestricted background mode' : 'Prevents Android from halting monitoring'}>
                {isBatteryOptimizationBypassed === true ? (
                  <Badge label="Ready" tone="success" />
                ) : isBatteryOptimizationBypassed === null || isBatteryOptimizationBypassed === 'unavailable' ? (
                  <Badge label={isBatteryOptimizationBypassed === null ? 'Checking' : 'Unavailable'} />
                ) : (
                  <Button
                    label="Set up"
                    size="sm"
                    variant="secondary"
                    onPress={() => {
                      if (Platform.OS === 'android') {
                        Linking.sendIntent('android.settings.IGNORE_BATTERY_OPTIMIZATION_SETTINGS').catch(() => Linking.openSettings().catch(() => {}));
                      } else {
                        Linking.openSettings().catch(() => {});
                      }
                    }}
                  />
                )}
              </SettingRow>
              <RowDivider />
              <SettingRow title="Exact alarm access" subtitle={canScheduleExactAlarms === true ? 'Allowed for background sirens' : 'Needed on Android 12+ so sirens ring on time'}>
                {canScheduleExactAlarms === true ? (
                  <Badge label="Allowed" tone="success" />
                ) : canScheduleExactAlarms === null || canScheduleExactAlarms === 'unavailable' ? (
                  <Badge label={canScheduleExactAlarms === null ? 'Checking' : 'Unavailable'} />
                ) : (
                  <Button label="Set up" size="sm" variant="secondary" onPress={() => OutageAlarm.openExactAlarmSettings()} />
                )}
              </SettingRow>
              <RowDivider />
              <SettingRow
                title="Background location"
                subtitle={
                  locationPermissions && locationPermissions !== 'unavailable' && locationPermissions.background
                    ? 'Granted (Allow all the time)'
                    : 'Optional — needed for Geofenced monitoring'
                }
              >
                {locationPermissions && locationPermissions !== 'unavailable' && locationPermissions.background ? (
                  <Badge label="Granted" tone="success" />
                ) : (
                  <Button
                    label="Enable"
                    size="sm"
                    variant="secondary"
                    onPress={async () => {
                      const fg = await requestForegroundLocationPermission();
                      if (!fg) return;
                      await requestBackgroundLocationPermission();
                      setLocationPermissions(await getLocationPermissions());
                    }}
                  />
                )}
              </SettingRow>
            </Card>
          </>
        );

      case 'developer':
        return (
          <>
            <SectionHeader title="Monitoring engine" right={<Badge label="Dev" tone="danger" />} />
            <Card>
              <View style={styles.diagHeader}>
                <Text style={[styles.diagTitle, { color: colors.textPrimary }]}>Foreground service</Text>
                <View style={styles.diagStatus}>
                  <StatusDot color={ForegroundServiceManager.isServiceRunning() ? colors.success : colors.danger} mode="steady" size={7} />
                  <Text style={[styles.diagStatusText, { color: ForegroundServiceManager.isServiceRunning() ? colors.successText : colors.dangerText }]}>
                    {ForegroundServiceManager.isServiceRunning() ? 'Running' : 'Stopped'}
                  </Text>
                </View>
              </View>
              {(
                [
                  ['State', fsState, fsState.includes('Error') ? colors.dangerText : colors.textPrimary],
                  ['Last result', fsLastResult, fsLastResult === 'Success' ? colors.successText : colors.dangerText],
                  ['Mode', diagMode, colors.textPrimary],
                  ['dataSync budget', diagBudget, diagBudget.startsWith('Exhausted') ? colors.dangerText : colors.textPrimary],
                  ['Fence latency', diagFenceLatency, colors.textPrimary],
                  ['Last poll', fsLastPoll, colors.textPrimary],
                  ['Next poll', fsNextPoll, colors.textPrimary],
                ] as [string, string, string][]
              ).map(([label, value, col], idx) => (
                <View key={label} style={[styles.diagRow, idx > 0 && { borderTopWidth: 1, borderTopColor: colors.divider }]}>
                  <Text style={[styles.diagLabel, { color: colors.textSecondary }]}>{label}</Text>
                  <Text style={[styles.diagValue, { color: col }]}>{value}</Text>
                </View>
              ))}
            </Card>

            {devOverridesStatus === 'ready' ? (
              <>
                <SectionHeader title="Simulators & overrides" />
                <Card>
                  <SettingRow title="Test alarm siren" subtitle="Trigger a live test siren">
                    <Button
                      label="Test"
                      size="sm"
                      variant="danger"
                      icon={<BellRing size={14} color={colors.textInverse} strokeWidth={2} />}
                      onPress={async () => {
                        try {
                          await requestNotificationPermissions();
                          await sendTestNotification({
                            ...settings,
                            alarmDurationSeconds: alarmDuration,
                            useAlarmSound,
                            onlyAlarmNoPopup,
                            alarmSoundName,
                          });
                          Alert.alert('Test sent', `Alarm scheduled for ${alarmDuration}s.`);
                        } catch {
                          Alert.alert('Error', 'Failed to send test alarm.');
                        }
                      }}
                    />
                  </SettingRow>
                  <RowDivider />
                  <SettingRow title="Mock telemetry overrides" subtitle="Override grid & battery values">
                    <AppSwitch value={devOverridesEnabled} onValueChange={(v) => { setDevDirty(true); setDevOverridesEnabled(v); }} />
                  </SettingRow>
                  {devOverridesEnabled ? (
                    <View style={{ marginTop: Spacing.sm }}>
                      <SegmentedControl
                        options={[
                          { value: 'on' as const, label: 'Grid on', icon: <PlugZap size={14} color={colors.success} strokeWidth={2} /> },
                          { value: 'off' as const, label: 'Grid off', icon: <CircleOff size={14} color={colors.danger} strokeWidth={2} /> },
                        ]}
                        value={devGridRelayStatus}
                        onChange={(v) => { setDevDirty(true); setDevGridRelayStatus(v); }}
                      />
                      <SegmentedControl
                        options={[
                          { value: 'CHARGE', label: 'Charge', icon: <BatteryCharging size={14} color={colors.charge} strokeWidth={2} /> },
                          { value: 'DISCHARGE', label: 'Discharge', icon: <Battery size={14} color={colors.discharge} strokeWidth={2} /> },
                          { value: 'IDLE', label: 'Idle', icon: <Pause size={14} color={colors.textSecondary} strokeWidth={2} /> },
                        ]}
                        value={devBatteryStatus}
                        onChange={(v) => { setDevDirty(true); setDevBatteryStatus(v); }}
                      />
                      <View style={styles.inputPair}>
                        <Input label="SoC (%)" value={devBatterySoc} onChangeText={(t) => { setDevDirty(true); setDevBatterySoc(t); }} keyboardType="numeric" maxLength={3} style={{ flex: 1 }} />
                        <Input label="Battery (W)" value={devBatteryPower} onChangeText={(t) => { setDevDirty(true); setDevBatteryPower(t); }} keyboardType="numeric" style={{ flex: 1 }} />
                      </View>
                      <View style={styles.inputPair}>
                        <Input label="Solar (W)" value={devPvPower} onChangeText={(t) => { setDevDirty(true); setDevPvPower(t); }} keyboardType="numeric" style={{ flex: 1 }} />
                        <Input label="Load (W)" value={devUsePower} onChangeText={(t) => { setDevDirty(true); setDevUsePower(t); }} keyboardType="numeric" style={{ flex: 1 }} />
                      </View>
                      <View style={styles.inputPair}>
                        <Input label="Cut in (s)" value={devScheduledPowerCutSeconds} onChangeText={(t) => { setDevDirty(true); setDevScheduledPowerCutSeconds(t); }} keyboardType="numeric" style={{ flex: 1 }} />
                        <Input label="Restore in (s)" value={devScheduledPowerOnSeconds} onChangeText={(t) => { setDevDirty(true); setDevScheduledPowerOnSeconds(t); }} keyboardType="numeric" style={{ flex: 1 }} />
                      </View>
                    </View>
                  ) : null}

                  <RowDivider />
                  <SettingRow title="Geofence simulator" subtitle="Exercise real ENTER / EXIT handlers" />
                  <View style={styles.inputPair}>
                    <Button
                      label="Simulate enter"
                      size="sm"
                      variant="secondary"
                      style={{ flex: 1 }}
                      onPress={async () => {
                        try {
                          await handleGeofenceTransition(true);
                          setZoneStatus('Inside home zone');
                          Alert.alert('Simulated enter', 'Monitoring service started.');
                        } catch { Alert.alert('Error', 'Set a home zone on the map first.'); }
                      }}
                    />
                    <Button
                      label="Simulate exit"
                      size="sm"
                      variant="secondary"
                      style={{ flex: 1 }}
                      onPress={async () => {
                        try {
                          await handleGeofenceTransition(false);
                          setZoneStatus('Outside home zone');
                          Alert.alert('Simulated exit', 'Service stopped and sirens muted.');
                        } catch { Alert.alert('Error', 'Failed to simulate EXIT.'); }
                      }}
                    />
                  </View>

                  <RowDivider />
                  <SettingRow title="Mock GPS position" subtitle="Overrides GPS for fence checks">
                    <Button
                      label="Home pin"
                      size="sm"
                      variant="secondary"
                      onPress={() => {
                        if (settings.homeZone) {
                          setDevDirty(true);
                          setDevMockPositionLat(String(settings.homeZone.lat));
                          setDevMockPositionLng(String(settings.homeZone.lng));
                        } else {
                          Alert.alert('No zone', 'Place your home pin on the map first.');
                        }
                      }}
                    />
                  </SettingRow>
                  <View style={styles.inputPair}>
                    <Input label="Mock lat" value={devMockPositionLat} onChangeText={(t) => { setDevDirty(true); setDevMockPositionLat(t); }} keyboardType="numeric" style={{ flex: 1 }} />
                    <Input label="Mock lng" value={devMockPositionLng} onChangeText={(t) => { setDevDirty(true); setDevMockPositionLng(t); }} keyboardType="numeric" style={{ flex: 1 }} />
                  </View>
                </Card>
              </>
            ) : null}
          </>
        );

      case 'account':
      default:
        return (
          <>
            <SectionHeader title="Application" />
            <Card>
              <Pressable onPress={() => { haptics.light(); navigation.navigate('About'); }} style={styles.rowButton}>
                <View style={[styles.navIcon, { backgroundColor: colors.brandFill }]}>
                  <ShieldCheck size={16} color={colors.brand} strokeWidth={2} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.rowBtnTitle, { color: colors.textPrimary }]}>About SolarGuard</Text>
                  <Text style={[styles.rowBtnSub, { color: colors.textSecondary }]}>Version, licenses & developer unlock</Text>
                </View>
                <ChevronRight size={17} color={colors.textSecondary} strokeWidth={1.85} />
              </Pressable>
              {AppLogger.enabled ? (
                <>
                  <RowDivider />
                  <Pressable onPress={() => { haptics.light(); setLogsModalVisible(true); }} style={styles.rowButton}>
                    <View style={[styles.navIcon, { backgroundColor: colors.warningFill }]}>
                      <CodeXml size={16} color={colors.warning} strokeWidth={2} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.rowBtnTitle, { color: colors.textPrimary }]}>Diagnostic logs (3 days)</Text>
                      <Text style={[styles.rowBtnSub, { color: colors.textSecondary }]}>
                        {logSummary
                          ? `${logSummary.count} entries · ${logSummary.errorCount} errors · ${logSummary.suddenExits} sudden exits`
                          : 'Dev build only · view, share or clear'}
                      </Text>
                    </View>
                    <ChevronRight size={17} color={colors.textSecondary} strokeWidth={1.85} />
                  </Pressable>
                </>
              ) : null}
            </Card>

            <SectionHeader title="Account" />
            <Card>
              <Button
                label="Sign out"
                variant="ghost"
                icon={<LogOut size={16} color={colors.dangerText} strokeWidth={1.9} />}
                full
                style={{ borderColor: colors.dangerBorder }}
                onPress={handleLogout}
              />
            </Card>
          </>
        );
    }
  };

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={[styles.root, { backgroundColor: colors.background }]}
    >
      <HorizonAura tone="brand" height={190} />

      <ScreenHeader
        transparent
        title={activeTitle}
        subtitle={
          autoSaveState === 'invalid' && autoSaveNote
            ? autoSaveNote
            : isWide
              ? 'Changes apply automatically'
              : `Settings · Changes apply automatically`
        }
        left={
          <HeaderAction
            onPress={() => navigation.goBack()}
            icon={<ArrowLeft size={19} color={colors.textPrimary} strokeWidth={1.9} />}
            accessibilityLabel="Back to Dashboard"
          />
        }
        right={
          <View style={styles.headerRight}>
            {autoSaveState !== 'idle' ? (
              <Animated.View entering={FadeIn.duration(140)} exiting={FadeOut.duration(220)}>
                <Badge
                  label={autoSaveState === 'saving' ? 'Saving…' : autoSaveState === 'saved' ? 'Saved' : 'Check'}
                  tone={autoSaveState === 'saved' ? 'success' : autoSaveState === 'invalid' ? 'warning' : 'neutral'}
                />
              </Animated.View>
            ) : null}
            {!isWide ? (
              <HeaderAction
                onPress={() => { haptics.light(); setSidebarOpen(true); }}
                icon={<Menu size={19} color={colors.textPrimary} strokeWidth={1.9} />}
                accessibilityLabel="Open settings sections menu"
              />
            ) : null}
          </View>
        }
      />

      <View style={styles.splitRow}>
        {/* Docked sidebar on wide screens / tablets */}
        {isWide ? (
          <View
            style={[
              styles.dockedSidebar,
              {
                backgroundColor: colors.surface1,
                borderRightColor: colors.divider,
              },
            ]}
          >
            {renderSidebarContent()}
          </View>
        ) : null}

        {/* Active section page */}
        <ScrollView
          ref={pageScrollRef}
          style={{ flex: 1 }}
          contentContainerStyle={[
            styles.pageScroll,
            {
              paddingBottom: 48 + insets.bottom,
              paddingLeft: PAGE_GUTTER + (isWide ? 0 : insets.left),
              paddingRight: PAGE_GUTTER + insets.right,
            },
          ]}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
        >
          {devOverridesEnabled ? (
            <View style={[styles.simBanner, { backgroundColor: colors.dangerFill, borderColor: colors.dangerBorder }]}>
              <TriangleAlert size={17} color={colors.dangerText} strokeWidth={2} />
              <Text style={[styles.simBannerText, { color: colors.dangerText }]}>Simulation mode active</Text>
              <Button
                label="Off"
                size="sm"
                variant="secondary"
                onPress={async () => {
                  setDevOverridesEnabled(false);
                  setDevDirty(false);
                  await DevOverridesStore.saveOverrides({ enabled: false });
                  refreshTelemetry().catch(() => {});
                }}
              />
            </View>
          ) : null}

          <Animated.View
            key={activePage}
            entering={hasSwitchedPageRef.current ? makeSectionEntering(pageDir) : undefined}
          >
            {renderPageBody()}
          </Animated.View>
        </ScrollView>
      </View>

      {/* Mobile slide-out Sidebar Drawer */}
      {!isWide && sidebarOpen ? (
        <View style={StyleSheet.absoluteFill}>
          <Animated.View
            entering={FadeIn.duration(220).easing(PAGE_EASING)}
            exiting={FadeOut.duration(180).easing(PAGE_EASING)}
            style={StyleSheet.absoluteFill}
          >
            <Pressable
              onPress={() => setSidebarOpen(false)}
              style={[StyleSheet.absoluteFill, { backgroundColor: colors.overlay }]}
              accessibilityLabel="Close menu"
            />
          </Animated.View>
          <Animated.View
            entering={SlideInLeft.duration(260).easing(PAGE_EASING)}
            exiting={SlideOutLeft.duration(200).easing(PAGE_EASING)}
            style={[
              styles.drawer,
              {
                backgroundColor: colors.surface1,
                borderRightColor: colors.border,
                paddingLeft: insets.left,
              },
              shadows.sheet as object,
            ]}
          >
            {renderSidebarContent()}
          </Animated.View>
        </View>
      ) : null}

      {toneSheetVisible ? (
        <Sheet
          visible={toneSheetVisible}
          title="Alarm tone"
          subtitle="Choose the siren sound played on outages"
          onClose={() => setToneSheetVisible(false)}
          rows={toneSheetRows}
        />
      ) : null}

      {AppLogger.enabled && logsModalVisible ? (
        <DiagnosticLogsModal
          visible={logsModalVisible}
          onClose={() => setLogsModalVisible(false)}
          onChanged={(summary) => setLogSummary(summary)}
        />
      ) : null}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  splitRow: {
    flex: 1,
    flexDirection: 'row',
  },
  dockedSidebar: {
    width: 244,
    borderRightWidth: 1,
  },
  drawer: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    width: 278,
    maxWidth: '82%',
    borderRightWidth: 1,
  },
  sidebarInner: {
    flex: 1,
    paddingHorizontal: Spacing.md,
  },
  sidebarHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.sm,
    marginBottom: Spacing.md,
  },
  sidebarTitle: {
    fontFamily: Typography.fontFamily.displayBold,
    fontSize: Typography.fontSize.xl,
    letterSpacing: -0.4,
  },
  sidebarClose: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sidebarList: {
    gap: 4,
  },
  navItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    paddingHorizontal: Spacing.sm + 2,
    paddingVertical: Spacing.sm + 3,
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
  },
  navIcon: {
    width: 34,
    height: 34,
    borderRadius: BorderRadius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  navTitle: {
    fontFamily: Typography.fontFamily.medium,
    fontSize: Typography.fontSize.sm + 0.5,
  },
  navTitleActive: {
    fontFamily: Typography.fontFamily.semiBold,
  },
  navSub: {
    fontFamily: Typography.fontFamily.regular,
    fontSize: 11.5,
    marginTop: 1,
  },
  pageScroll: {
    paddingTop: Spacing.xs,
    width: '100%',
    maxWidth: 620,
    alignSelf: 'center',
  },
  simBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    borderRadius: BorderRadius.card,
    borderWidth: 1,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm + 2,
    marginBottom: Spacing.sm,
  },
  simBannerText: {
    flex: 1,
    fontFamily: Typography.fontFamily.semiBold,
    fontSize: Typography.fontSize.sm,
  },
  themeGrid: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  themeCard: {
    flex: 1,
    borderRadius: BorderRadius.lg,
    padding: 6,
    alignItems: 'center',
    gap: 6,
  },
  themeSwatch: {
    width: '100%',
    height: 46,
    borderRadius: BorderRadius.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    position: 'relative',
  },
  swatchSplitRight: {
    position: 'absolute',
    right: 0,
    top: 0,
    bottom: 0,
    width: '50%',
    backgroundColor: '#161F30',
  },
  themeCheck: {
    position: 'absolute',
    top: 4,
    right: 4,
    width: 15,
    height: 15,
    borderRadius: 7.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  themeLabel: {
    fontFamily: Typography.fontFamily.semiBold,
    fontSize: 11.5,
  },
  inputPair: {
    flexDirection: 'row',
    gap: Spacing.sm + 2,
    marginTop: Spacing.md,
  },
  inlineValue: {
    fontFamily: Typography.fontFamily.monoMedium,
    fontSize: Typography.fontSize.sm,
    fontVariant: ['tabular-nums'],
  },
  rowButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    paddingVertical: Spacing.xs,
    minHeight: 46,
  },
  rowBtnTitle: {
    fontFamily: Typography.fontFamily.medium,
    fontSize: Typography.fontSize.base,
  },
  rowBtnSub: {
    fontFamily: Typography.fontFamily.regular,
    fontSize: Typography.fontSize.xs,
    marginTop: 1,
  },
  thresholdRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: Spacing.md,
  },
  thresholdLabel: {
    fontFamily: Typography.fontFamily.medium,
    fontSize: Typography.fontSize.sm,
  },
  mapLaunchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    paddingVertical: Spacing.xs,
  },
  mapLaunchIcon: {
    width: 48,
    height: 48,
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  mapLaunchTitle: {
    fontFamily: Typography.fontFamily.semiBold,
    fontSize: Typography.fontSize.base,
  },
  mapLaunchSub: {
    fontFamily: Typography.fontFamily.regular,
    fontSize: Typography.fontSize.xs,
    marginTop: 2,
  },
  mapLaunchHint: {
    fontFamily: Typography.fontFamily.regular,
    fontSize: 11,
    marginTop: 2,
  },
  stationList: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.sm,
  },
  stationChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    borderRadius: BorderRadius.md,
    borderWidth: 1,
    minHeight: 40,
  },
  stationChipText: {
    fontFamily: Typography.fontFamily.semiBold,
    fontSize: Typography.fontSize.sm,
  },
  slabList: {
    gap: Spacing.sm,
  },
  slabRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  slabLabel: {
    fontFamily: Typography.fontFamily.monoMedium,
    fontSize: Typography.fontSize.xs,
    fontVariant: ['tabular-nums'],
  },
  hintText: {
    fontFamily: Typography.fontFamily.regular,
    fontSize: 11.5,
    marginTop: 4,
    lineHeight: 16,
  },
  diagHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Spacing.sm,
  },
  diagTitle: {
    fontFamily: Typography.fontFamily.semiBold,
    fontSize: Typography.fontSize.sm,
  },
  diagStatus: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  diagStatusText: {
    fontFamily: Typography.fontFamily.semiBold,
    fontSize: Typography.fontSize.xs,
  },
  diagRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 7,
  },
  diagLabel: {
    fontFamily: Typography.fontFamily.regular,
    fontSize: Typography.fontSize.xs,
  },
  diagValue: {
    fontFamily: Typography.fontFamily.monoMedium,
    fontSize: Typography.fontSize.xs,
    fontVariant: ['tabular-nums'],
    flexShrink: 1,
    textAlign: 'right',
    marginLeft: Spacing.sm,
  },
});

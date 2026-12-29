// SolarGuard — TypeScript interfaces for SolarOS API responses

export interface AuthTokens {
  access_token: string;
  refresh_token: string;
  expires_in: number;
  token_type: string;
}

export interface TelemetryData {
  // Grid
  gridRelayStatus: 'on' | 'off';
  wireStatus?: 'PURCHASE' | 'STATIC' | 'FEEDIN' | string; // Optional/legacy
  wirePower: number;          // Watts — grid import (+) or export (-)
  gridValue?: number;         // Today's Exported Energy (kWh)
  gridMonth?: number;         // Monthly Export
  gridYear?: number;          // Yearly Export
  gridTotal?: number;         // Lifetime Export
  buyValue?: number;          // Today's Imported Energy (kWh)
  buyMonth?: number;          // Monthly Imported Energy
  buyYear?: number;           // Yearly Imported Energy
  buyTotal?: number;          // Lifetime Imported Energy

  // Battery
  batteryStatus: 'CHARGE' | 'DISCHARGE' | 'IDLE' | string;
  batterySoc: number;         // 0–100 %
  batteryBv: number;          // Volts
  batteryPower: number;       // Watts — current battery power
  chargeValue?: number;       // Today's Battery Charge Energy (kWh)
  dischargeValue?: number;    // Today's Battery Discharge Energy (kWh)
  chargeMonth?: number;
  chargeYear?: number;
  chargeTotal?: number;
  dischargeMonth?: number;
  dischargeYear?: number;
  dischargeTotal?: number;

  // Solar PV
  pvPower?: number;           // W — total PV generation (keeps current power generation display as requested)
  generationValue?: number;   // Today's Solar Generation (kWh)
  generationMonth?: number;   // Monthly Solar Generation (kWh)
  generationYear?: number;    // Yearly Solar Generation (kWh)
  generationTotal?: number;   // Lifetime Solar Generation (kWh)

  // Load / Consumption
  usePower?: number;          // W — house consumption
  useValue?: number;          // Today's Consumption (kWh)
  useMonth?: number;          // Monthly Consumption (kWh)
  useYear?: number;           // Yearly Consumption (kWh)
  useTotal?: number;          // Lifetime Consumption (kWh)

  // System metadata
  collectorCount?: number;
  inverterCount?: number;
  batteryCount?: number;
  systemId?: string | number;
  lastUpdateTime?: string | number;
  /** Parsed Unix ms timestamp of when the inverter last reported telemetry. */
  sourceTimestampMs?: number;
}

export interface OutageRecord {
  id: string;
  systemId?: string;
  startBatterySoc?: number;
  endBatterySoc?: number;
  startTime: number;        // Unix ms
  endTime?: number;         // Unix ms (undefined = still ongoing)
  durationMs?: number;      // ms
  minBatterySoc?: number;   // Lowest SoC during outage
  maxLoadW?: number;        // Peak load during outage
}

export type GridStatus = 'on' | 'off' | 'unknown';

/** Solar export settlement arrangement (KSERC Renewable Energy Regulations 2025). */
export type SolarScheme = 'net-metering' | 'net-billing' | 'gross-metering';

/** A slab definition: units up to `upTo` (cumulative monthly bound) billed at `rate`. */
export interface TariffSlab {
  upTo: number;   // cumulative monthly unit bound (Infinity for the open top band)
  rate: number;   // ₹ / kWh
}

/**
 * KSEB LT-1A domestic tariff configuration. Every rate lives here —
 * persisted in settings — so KSERC's April revisions (or a user's paper
 * bill) can correct the model without an app update.
 */
export interface TariffConfig {
  scheme: SolarScheme;
  /** Telescopic blocks (≤250 units/mo): cumulative bounds 50/100/150/200/250 */
  telescopicSlabs: TariffSlab[];
  /** Non-telescopic bands (>250 units/mo): whole-month band rates */
  nonTelescopicBands: TariffSlab[];
  /** Kerala electricity duty, % of energy charge */
  electricityDutyPercent: number;
  /** Average Pooled Power Cost (₹/kWh) — annual settlement of banked surplus */
  appcRate: number;
  /** Slab thresholds are per-month; multiply for bi-monthly cycles */
  monthlyCycleFactor: number;
}

/** Home zone geofence configuration (lat/lng + radius in meters). */
export interface HomeZone {
  lat: number;
  lng: number;
  radiusMeters: number;
}

/**
 * How telemetry monitoring is kept alive:
 * - 'always': legacy behavior — foreground service runs unconditionally.
 * - 'geofenced': foreground service runs only while inside the home zone;
 *   outside it, Android geofencing wakes the app and alarms are notification-only.
 */
export type MonitoringMode = 'always' | 'geofenced';

export type ThemeMode = 'system' | 'light' | 'dark' | 'amoled';

export interface AppSettings {
  alarmDurationSeconds: number;        // 5, 10, 15, 30 seconds
  useAlarmSound: boolean;              // true = alarm.wav, false = default system sound
  onlyAlarmNoPopup: boolean;           // true = silences the banner (low importance), keeps sound
  alarmSoundName: 'alarm' | 'siren' | 'digital_beep' | 'chime';
  alertOnPowerCut: boolean;
  alertOnGridOffOnly: boolean;
  alertOnBatteryDischarge: boolean;
  alertOnOverSolarLoad: boolean;       // house load > solar PV output
  alertOnBatteryPercent: boolean;      // custom battery SoC trigger
  batteryWarningThreshold: number;     // 10% to 50%
  
  // V2 additions
  batteryCapacity: number;             // in kWh, e.g. 5.12
  activeStationId: string | null;      // Selected station ID
  refreshIntervalMinutes: number;      // 5, 10, 15 etc.
  quietHoursStart: string;             // HH:MM format
  quietHoursEnd: string;               // HH:MM format
  quietHoursEnabled: boolean;
  amoledTheme: boolean;
  themeMode?: ThemeMode;
  foregroundServiceEnabled: boolean;

  // V3 additions — location-aware monitoring
  monitoringMode: MonitoringMode;
  homeZone: HomeZone | null;
  /** true = keep WorkManager ~15m remote polling (silent alerts, no siren) while outside home zone; false = pause everything until ENTER */
  remotePollingEnabled?: boolean;
  /** true = keep legacy always-on behavior when no zone is configured */
  homeZoneFallbackAlways?: boolean;

  // Tariffs
  /** KSEB slab tariff config (V4) — supersedes the flat rates below */
  tariff?: TariffConfig;
  /** @deprecated V4 — flat rates replaced by tariff slabs; kept for migration */
  tariffImportRate?: number;
  tariffExportRate?: number;
}

export interface AppState {
  isLoggedIn: boolean;
  systemId: string | null;
  tokens: AuthTokens | null;
  telemetry: TelemetryData | null;
  lastFetchTime: number | null;
  outageHistory: OutageRecord[];
  isLoading: boolean;
  error: string | null;
  settings: AppSettings;
}

export interface NotificationPayload {
  title: string;
  body: string;
  data?: Record<string, unknown>;
}

import * as Notifications from 'expo-notifications';
import Constants, { ExecutionEnvironment } from 'expo-constants';
import { Platform } from 'react-native';
import { TelemetryData, AppSettings } from '../types/telemetry';
import { DEFAULT_SETTINGS } from '../storage/settingsStore';
import { serviceColors } from '../theme/serviceColors';
import OutageAlarm from '../../modules/outage-alarm';

export const ALARM_SOUND_OPTIONS = [
  { id: 'alarm' as const, name: 'Classic Siren', file: 'alarm.wav' },
  { id: 'siren' as const, name: 'Emergency Warble', file: 'siren.wav' },
  { id: 'digital_beep' as const, name: 'Digital Alert Beeps', file: 'digital_beep.wav' },
  { id: 'chime' as const, name: 'Gentle Chime', file: 'chime.wav' },
];

// â”€â”€â”€ Expo Go guard â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
const isExpoGo =
  Constants.executionEnvironment === ExecutionEnvironment.StoreClient;

if (!isExpoGo) {
  Notifications.setNotificationHandler({
    handleNotification: async (notification) => ({
      shouldShowAlert: true,
      shouldPlaySound: notification.request.content.data?.sgSilent !== true,
      shouldSetBadge: false,
      shouldShowBanner: true,
      shouldShowList: true,
    }),
  });
}

// â”€â”€â”€ Permission & Channel Setup â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

export async function registerNotificationChannels(): Promise<void> {
  if (isExpoGo) return;

  if (Platform.OS === 'android') {
    // 1. Standard Alerts (High importance, system sound)
    await Notifications.setNotificationChannelAsync('solarguard', {
      name: 'SolarGuard Alerts',
      importance: Notifications.AndroidImportance.HIGH,
      vibrationPattern: [0, 250, 250, 250],
      lightColor: serviceColors.brand,
    });

    // 2. Battery Warnings (High importance, system sound)
    await Notifications.setNotificationChannelAsync('solarguard_low', {
      name: 'Battery Warnings',
      importance: Notifications.AndroidImportance.HIGH,
      vibrationPattern: [0, 200, 100, 200],
      lightColor: serviceColors.danger,
    });

    // 3. Silent Alerts (Default importance, system sound, no popup banner)
    await Notifications.setNotificationChannelAsync('solarguard_silent', {
      name: 'Silent Alerts',
      importance: Notifications.AndroidImportance.DEFAULT,
      lightColor: serviceColors.brand,
    });

    for (const noPopup of [false, true]) {
      await Notifications.setNotificationChannelAsync(noPopup ? 'sg_quiet_no_popup' : 'sg_quiet', {
        name: noPopup ? 'Quiet Hours (No Popup)' : 'Quiet Hours',
        importance: noPopup ? Notifications.AndroidImportance.DEFAULT : Notifications.AndroidImportance.HIGH,
        sound: null,
        enableVibrate: false,
      });
    }

    // Visual-only alarm channels used when native OutageAlarmService owns audio
    // so Expo's notification channel never double-plays over MediaPlayer.
    await Notifications.setNotificationChannelAsync('sg_alarm_visual', {
      name: 'Power Cut Alerts (Native Siren Audio)',
      importance: Notifications.AndroidImportance.MAX,
      vibrationPattern: [0, 500, 250, 500, 250, 500],
      lightColor: serviceColors.danger,
      sound: null,
    });
    await Notifications.setNotificationChannelAsync('sg_alarm_visual_no_popup', {
      name: 'Power Cut Alerts (Native Siren, No Popup)',
      importance: Notifications.AndroidImportance.DEFAULT,
      vibrationPattern: [0, 500, 250, 500],
      lightColor: serviceColors.danger,
      sound: null,
    });

    // 4. Power Cut Alarms (Default/legacy channel, custom alarm sound)
    await Notifications.setNotificationChannelAsync('solarguard_alarm_v2', {
      name: 'Power Cut Alarms (Default)',
      importance: Notifications.AndroidImportance.MAX,
      vibrationPattern: [0, 500, 250, 500, 250, 500],
      lightColor: serviceColors.danger,
      sound: 'alarm.wav',
    });

    // 5. Silent Power Cut Alarms (Default/legacy channel, custom alarm sound, no popup)
    await Notifications.setNotificationChannelAsync('solarguard_silent_alarm_v2', {
      name: 'Silent Power Cut Alarms (Default)',
      importance: Notifications.AndroidImportance.DEFAULT,
      vibrationPattern: [0, 500, 250, 500],
      lightColor: serviceColors.danger,
      sound: 'alarm.wav',
    });

    // 6. Register specific channels for each customizable alarm sound
    for (const option of ALARM_SOUND_OPTIONS) {
      // Standard channel (Max importance, alert banner popup)
      await Notifications.setNotificationChannelAsync(`sg_alarm_v2_${option.id}`, {
        name: `Power Cut Alarm (${option.name})`,
        importance: Notifications.AndroidImportance.MAX,
        vibrationPattern: [0, 500, 250, 500, 250, 500],
        lightColor: serviceColors.danger,
        sound: option.file, // Android resource name WITH extension
      });

      // Silent/No-Popup channel (Default importance, keeps sound)
      await Notifications.setNotificationChannelAsync(`sg_silent_alarm_v2_${option.id}`, {
        name: `Silent Alarm (${option.name})`,
        importance: Notifications.AndroidImportance.DEFAULT,
        vibrationPattern: [0, 500, 250, 500],
        lightColor: serviceColors.danger,
        sound: option.file,
      });
    }
  }
}

export async function requestNotificationPermissions(): Promise<boolean> {
  await registerNotificationChannels();

  if (isExpoGo) {
    console.info(
      '[SolarGuard] Notifications are not available in Expo Go (SDK 53+). ' +
      'Use a development build for full notification support.'
    );
    return false;
  }

  const { status: existingStatus } = await Notifications.getPermissionsAsync();
  if (existingStatus === 'granted') return true;

  const { status } = await Notifications.requestPermissionsAsync();
  return status === 'granted';
}

// â”€â”€â”€ Shared helper â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

async function scheduleNotification(
  content: Notifications.NotificationContentInput & { channelId?: string }
): Promise<string | undefined> {
  if (isExpoGo) {
    console.info(`[SolarGuard Notification] ${content.title}: ${content.body}`);
    return undefined;
  }
  const { channelId, ...notificationContent } = content;
  return await Notifications.scheduleNotificationAsync({
    content: { ...notificationContent, data: { ...content.data, sgSilent: content.sound === false } },
    // Expo reads the Android channel from the trigger, not the content.
    trigger: Platform.OS === 'android' && channelId ? { channelId } : null,
  });
}

export function isWithinQuietHours(settings: AppSettings, now = new Date()): boolean {
  if (!settings.quietHoursEnabled) return false;
  const parseTime = (value: string): number | null => {
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(value)) return null;
    const [hours, minutes] = value.split(':').map(Number);
    return hours * 60 + minutes;
  };
  const start = parseTime(settings.quietHoursStart);
  const end = parseTime(settings.quietHoursEnd);
  if (start === null || end === null || start === end) return false;
  const minute = now.getHours() * 60 + now.getMinutes();
  return start < end ? minute >= start && minute < end : minute >= start || minute < end;
}

export function stopOutageAlarm(): void {
  if (Platform.OS !== 'android') return;
  try { OutageAlarm.stopAlarm(); }
  catch (error) { console.warn('Failed to stop native alarm:', error); }
}

// â”€â”€â”€ Sound Options & Dynamic routing helper â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

interface RouteConfig {
  channelId: string;
  sound: string | boolean;
  /** whether the native siren (OutageAlarm) may be triggered */
  allowSiren: boolean;
}

/**
 * Context for an outgoing alert. `remote: true` = device is outside the home
 * zone: sirens are suppressed, standard notification sound only.
 */
export interface AlertContext {
  remote?: boolean;
}

function getNotificationRouting(
  isCritical: boolean,
  settings: AppSettings,
  context: AlertContext = {}
): RouteConfig {
  const remote = context.remote === true;
  const useAlarm = isCritical && settings.useAlarmSound && !remote;
  const noPopup = settings.onlyAlarmNoPopup;
  const soundId = settings.alarmSoundName ?? 'alarm';

  if (isWithinQuietHours(settings)) {
    return { channelId: noPopup ? 'sg_quiet_no_popup' : 'sg_quiet', sound: false, allowSiren: false };
  }

  if (useAlarm) {
    const option = ALARM_SOUND_OPTIONS.find(o => o.id === soundId) ?? ALARM_SOUND_OPTIONS[0];
    return {
      channelId: noPopup ? `sg_silent_alarm_v2_${option.id}` : `sg_alarm_v2_${option.id}`,
      sound: Platform.OS === 'ios' ? option.file : true,
      allowSiren: true,
    };
  }

  // Standard sound path. Remote (outside-zone) critical alerts intentionally
  // land here too: system notification sound, never the siren.
  return {
    channelId: noPopup ? 'solarguard_silent' : 'solarguard',
    sound: true,
    allowSiren: !remote,
  };
}

/**
 * Start the native Android siren independently of Expo notification delivery.
 * Returns true if the native alarm accepted playback (meaning it owns audio),
 * or false if unavailable/failed so the notification channel can fall back to
 * playing its own sound.
 */
function tryTriggerNativeAlarm(options: {
  reason: string;
  sound: string;
  duration: number;
  noPopup: boolean;
}): boolean {
  if (Platform.OS !== 'android') return false;
  try {
    OutageAlarm.triggerAlarm({
      reason: options.reason,
      sound: options.sound,
      duration: options.duration,
      noPopup: options.noPopup,
      triggerTime: Date.now(),
    });
    return true;
  } catch (err) {
    console.warn('Failed to trigger native alarm:', err);
    return false;
  }
}

// ─── Notification triggers ────────────────────────────────────────────────────

export async function sendPowerCutNotification(
  telemetry: TelemetryData,
  settings: AppSettings = DEFAULT_SETTINGS,
  context: AlertContext = {}
): Promise<void> {
  const soc = telemetry.batterySoc ?? 0;
  const load = telemetry.usePower ?? Math.abs(telemetry.batteryPower ?? 0);
  const routing = getNotificationRouting(true, settings, context);

  // Trigger the native siren before scheduling the Expo notification so a
  // notification permission/scheduling failure never silences an active outage.
  const nativeOwnsAudio =
    Platform.OS === 'android' && routing.allowSiren && settings.useAlarmSound
      ? tryTriggerNativeAlarm({
          reason: 'POWER_CUT',
          sound: settings.alarmSoundName ?? 'alarm',
          duration: settings.alarmDurationSeconds,
          noPopup: settings.onlyAlarmNoPopup,
        })
      : false;

  const channelId = nativeOwnsAudio
    ? (settings.onlyAlarmNoPopup ? 'sg_alarm_visual_no_popup' : 'sg_alarm_visual')
    : routing.channelId;

  await scheduleNotification({
    title: 'Power Cut Detected',
    body:
      `Your home is now running on battery backup.\n` +
      `Battery: ${soc}% · Load: ${load}W`,
    data: { type: 'POWER_CUT', remote: context.remote === true },
    sound: nativeOwnsAudio ? false : (routing.sound as any),
    color: serviceColors.danger,
    ...(Platform.OS === 'android' && { channelId }),
  });
}

export async function sendGridRestoredNotification(
  durationMs: number,
  soc: number,
  settings: AppSettings = DEFAULT_SETTINGS,
  socDrop: number = 0,
  context: AlertContext = {}
): Promise<void> {
  const minutes = Math.floor(durationMs / 60000);
  const hours = Math.floor(minutes / 60);
  const mins = minutes % 60;
  const durationStr = hours > 0 ? `${hours}h ${mins}m` : `${minutes}m`;
  const routing = getNotificationRouting(false, settings, context);

  let nativeOwnsAudio = false;
  if (Platform.OS === 'android') {
    if (routing.allowSiren && settings.useAlarmSound) {
      // Preempt any running siren directly inside OutageAlarmService with the
      // restoration chime instead of calling stopAlarm() + triggerAlarm()
      // back-to-back (which raced service teardown and dropped the chime).
      nativeOwnsAudio = tryTriggerNativeAlarm({
        reason: 'GRID_RESTORED',
        sound: 'chime',
        duration: 5,
        noPopup: settings.onlyAlarmNoPopup,
      });
      if (!nativeOwnsAudio) {
        stopOutageAlarm();
      }
    } else {
      // Always silence any running siren when grid restores without chime.
      stopOutageAlarm();
    }
  }

  const channelId = nativeOwnsAudio
    ? (settings.onlyAlarmNoPopup ? 'sg_alarm_visual_no_popup' : 'sg_alarm_visual')
    : routing.channelId;

  await scheduleNotification({
    title: 'Grid Restored',
    body: `Duration: ${durationStr}\nBattery used: ${socDrop}%`,
    data: { type: 'GRID_RESTORED', durationMs, soc },
    sound: nativeOwnsAudio ? false : (routing.sound as any),
    color: serviceColors.success,
    ...(Platform.OS === 'android' && { channelId }),
  });
}

export async function sendBatteryLowNotification(
  soc: number,
  loadW: number,
  settings: AppSettings = DEFAULT_SETTINGS,
  context: AlertContext = {}
): Promise<void> {
  const routing = getNotificationRouting(false, settings, context);
  const batteryCapacity = settings.batteryCapacity ?? 5.12;
  const capacityWh = batteryCapacity * 1000;
  const usableEnergyWh = capacityWh * (soc / 100);
  const actualLoad = loadW > 0 ? loadW : 100;
  const remainingHours = usableEnergyWh / actualLoad;
  const totalMins = Math.round(remainingHours * 60);
  
  const remainingStr = totalMins >= 60 
    ? `${Math.floor(totalMins / 60)}h ${totalMins % 60}m` 
    : `${totalMins} minutes`;

  await scheduleNotification({
    title: 'Battery Low',
    body: `Battery: ${soc}%\nEstimated backup: ${remainingStr}\nCurrent load: ${loadW}W`,
    data: { type: 'BATTERY_LOW', soc, loadW },
    sound: routing.sound as any,
    color: serviceColors.brand,
    ...(Platform.OS === 'android' && { channelId: routing.channelId }),
  });
}

export async function sendBatteryCriticalNotification(
  soc: number,
  settings: AppSettings = DEFAULT_SETTINGS,
  context: AlertContext = {}
): Promise<void> {
  const routing = getNotificationRouting(true, settings, context);

  const nativeOwnsAudio =
    Platform.OS === 'android' && routing.allowSiren && settings.useAlarmSound
      ? tryTriggerNativeAlarm({
          reason: 'BATTERY_CRITICAL',
          sound: settings.alarmSoundName ?? 'alarm',
          duration: settings.alarmDurationSeconds,
          noPopup: settings.onlyAlarmNoPopup,
        })
      : false;

  const channelId = nativeOwnsAudio
    ? (settings.onlyAlarmNoPopup ? 'sg_alarm_visual_no_popup' : 'sg_alarm_visual')
    : routing.channelId;

  await scheduleNotification({
    title: 'Battery Critical',
    body: `Battery at ${soc}% — shutdown imminent if grid doesn't restore soon.`,
    data: { type: 'BATTERY_CRITICAL', soc, remote: context.remote === true },
    sound: nativeOwnsAudio ? false : (routing.sound as any),
    color: serviceColors.danger,
    ...(Platform.OS === 'android' && { channelId }),
  });
}

export async function sendSolarMilestoneNotification(
  generationKwh: number,
  settings: AppSettings = DEFAULT_SETTINGS
): Promise<void> {
  const routing = getNotificationRouting(false, settings);

  await scheduleNotification({
    title: 'Great Day!',
    body: `Today's generation: ${generationKwh.toFixed(1)}kWh`,
    data: { type: 'SOLAR_MILESTONE', generationKwh },
    sound: routing.sound as any,
    color: serviceColors.brand,
    ...(Platform.OS === 'android' && { channelId: routing.channelId }),
  });
}

// â”€â”€â”€ Extra custom alerts â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

export async function sendOverSolarLoadNotification(
  loadW: number,
  pvPowerW: number,
  settings: AppSettings = DEFAULT_SETTINGS,
  context: AlertContext = {}
): Promise<void> {
  const routing = getNotificationRouting(false, settings, context);

  await scheduleNotification({
    title: 'Load Exceeds Solar Output',
    body: `House consumption (${loadW}W) is higher than Solar Generation (${pvPowerW}W). Drawing remaining power from battery/grid.`,
    data: { type: 'OVER_SOLAR_LOAD', loadW, pvPowerW },
    sound: routing.sound as any,
    color: serviceColors.brand,
    ...(Platform.OS === 'android' && { channelId: routing.channelId }),
  });
}

export async function sendBatteryDischargingNotification(
  loadW: number,
  settings: AppSettings = DEFAULT_SETTINGS,
  context: AlertContext = {}
): Promise<void> {
  const routing = getNotificationRouting(false, settings, context);

  await scheduleNotification({
    title: 'System Discharging Battery',
    body: `Your battery is currently discharging to power your home load of ${loadW}W.`,
    data: { type: 'BATTERY_DISCHARGE', loadW },
    sound: routing.sound as any,
    color: serviceColors.brand,
    ...(Platform.OS === 'android' && { channelId: routing.channelId }),
  });
}

export async function sendTestNotification(
  settings: AppSettings = DEFAULT_SETTINGS,
  context: AlertContext = {}
): Promise<void> {
  const routing = getNotificationRouting(true, settings, context);

  const nativeOwnsAudio =
    Platform.OS === 'android' && routing.allowSiren && settings.useAlarmSound
      ? tryTriggerNativeAlarm({
          reason: 'ALARM_TEST',
          sound: settings.alarmSoundName ?? 'alarm',
          duration: settings.alarmDurationSeconds,
          noPopup: settings.onlyAlarmNoPopup,
        })
      : false;

  const channelId = nativeOwnsAudio
    ? (settings.onlyAlarmNoPopup ? 'sg_alarm_visual_no_popup' : 'sg_alarm_visual')
    : routing.channelId;

  await scheduleNotification({
    title: 'Outage Alarm Test',
    body: 'SolarGuard alarm sound test is working successfully!',
    data: { type: 'ALARM_TEST' },
    sound: nativeOwnsAudio ? false : (routing.sound as any),
    color: serviceColors.danger,
    ...(Platform.OS === 'android' && { channelId }),
  });
}

// â”€â”€â”€ Expo Go notice helper â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

export function isRunningInExpoGo(): boolean {
  return isExpoGo;
}

import * as TaskManager from 'expo-task-manager';
import * as BackgroundTask from 'expo-background-task';
import { LocationGeofencingEventType } from 'expo-location';
import { fetchTelemetry } from '../api/solar';
import { Store } from '../storage/secureStore';
import { SettingsStore } from '../storage/settingsStore';
import { GeofenceStore } from '../storage/geofenceStore';
import { detectAndAlert } from './stateDetector';
import { ForegroundServiceManager } from './foregroundService';
import {
  GEOFENCE_TASK,
  GEOFENCE_REMOTE_POLL_TASK,
  armRemotePolling,
  disarmRemotePolling,
} from './remotePolling';
import { isDataSyncBudgetEnforced, DataSyncBudgetStore } from '../storage/dataSyncBudgetStore';

export { GEOFENCE_TASK };

/**
 * Notify the user when Android rejects starting the location foreground service
 * from a background geofence ENTER wake, so they are never silently unprotected.
 */
async function notifyResumeMonitoring(): Promise<void> {
  try {
    // Lazy-loaded so headless unit tests without expo-notifications keep working.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const Notifications = require('expo-notifications') as typeof import('expo-notifications');
    await Notifications.scheduleNotificationAsync({
      content: {
        title: 'Back in home zone — tap to resume',
        body: 'Android paused background monitoring. Open SolarGuard to re-arm outage sirens.',
        data: { type: 'RESUME_MONITORING' },
        sound: true,
      },
      trigger: { channelId: 'solarguard' },
    });
  } catch (err) {
    console.warn('[GeofenceTask] Could not post resume notification:', err);
  }
}

/**
 * Run one telemetry poll + detection with the fence context applied.
 */
export async function pollOnce(remote: boolean): Promise<void> {
  const systemId = await Store.getSystemId();
  if (!systemId) return;

  const settings = await SettingsStore.loadSettings();
  const version = Store.getSessionVersion();
  const telemetry = await fetchTelemetry(systemId);
  if (version !== Store.getSessionVersion() || systemId !== await Store.getSystemId()) return;
  await detectAndAlert(telemetry, settings, { remote });
}

/**
 * Determine whether a background-fetch run should perform a remote poll.
 * Admits:
 *  1. Geofenced mode + outside home zone ONLY when `remotePollingEnabled !== false`
 *     ("Polling always on" — keeps silent notifications active while away; when OFF,
 *     everything pauses until Android wakes the app on ENTER).
 *  2. Geofenced mode + inside/unknown zone when the local FGS isn't running
 *     (safety net for blocked background FGS starts).
 *  3. Android 15+ dataSync budget exhaustion in 'always' mode.
 */
export async function shouldRemotePoll(): Promise<boolean> {
  const settings = await SettingsStore.loadSettings();

  if (settings.monitoringMode === 'geofenced' && settings.homeZone) {
    const state = await GeofenceStore.getState();
    if (state.inside === false) {
      return settings.remotePollingEnabled !== false;
    }
    if (state.inside !== true || !ForegroundServiceManager.isServiceRunning()) {
      return true;
    }
  }

  if (!isDataSyncBudgetEnforced()) return false;
  const budget = await DataSyncBudgetStore.getState();
  return budget.exhausted === true;
}

/**
 * Shared ENTER/EXIT transition handler called by both Play Services headless
 * geofence events and the Developer Options geofence simulator.
 */
export async function handleGeofenceTransition(isEnter: boolean): Promise<void> {
  const settings = await SettingsStore.loadSettings();
  if (settings.monitoringMode !== 'geofenced' || !settings.homeZone || !(await Store.getSystemId())) return;
  const transitionStart = Date.now();
  const keepRemotePolling = settings.remotePollingEnabled !== false;

  if (isEnter) {
    await GeofenceStore.setState({ inside: true, lastTransitionAt: transitionStart });
    await GeofenceStore.recordEvent({ kind: 'ENTER', at: transitionStart });
    await GeofenceStore.stampBootMarker();

    if (keepRemotePolling) {
      await armRemotePolling().catch(() => {});
    }

    try {
      await ForegroundServiceManager.startService('geofence-enter');
      const latency = Date.now() - transitionStart;
      await GeofenceStore.recordTransitionLatency('ENTER', latency);
      console.log(`[GeofenceTask] ENTER -> monitoring service started (${latency}ms).`);
    } catch (err) {
      console.warn('[GeofenceTask] ENTER -> FGS start failed:', err);
      // Safety net: keep remote checks alive (if allowed) and tell the user
      // immediately instead of silently leaving sirens disarmed.
      if (keepRemotePolling) {
        await armRemotePolling().catch(() => {});
      }
      await notifyResumeMonitoring();
    }
  } else {
    await GeofenceStore.setState({ inside: false, lastTransitionAt: transitionStart });
    await GeofenceStore.recordEvent({ kind: 'EXIT', at: transitionStart });
    await GeofenceStore.stampBootMarker();

    // Always stop the local monitoring service first (before any HTTP or deadline).
    await ForegroundServiceManager.stopService().catch((err) => {
      console.warn('[GeofenceTask] EXIT -> FGS stop failed:', err);
    });

    if (keepRemotePolling) {
      // "Polling always on": ensure remote checks are armed and update baseline.
      await armRemotePolling().catch(() => {});
      try {
        await pollOnce(true);
      } catch (err) {
        console.warn('[GeofenceTask] EXIT -> final poll failed:', err);
      }
    } else {
      // Full pause outside home zone: disarm WorkManager until ENTER wakes us.
      await disarmRemotePolling().catch(() => {});
    }

    const latency = Date.now() - transitionStart;
    await GeofenceStore.recordTransitionLatency('EXIT', latency).catch(() => {});
    console.log(
      `[GeofenceTask] EXIT -> monitoring stopped (remotePolling=${keepRemotePolling}, ${latency}ms).`,
    );
  }
}

async function geofenceTaskExecutor({
  data,
  error,
}: TaskManager.TaskManagerTaskBody<{
  eventType: number;
  region?: { identifier?: string; latitude?: number; longitude?: number };
}>): Promise<void> {
  if (error) {
    console.warn('[GeofenceTask] Error:', error.message);
    await GeofenceStore.recordEvent({
      kind: 'ERROR',
      at: Date.now(),
      detail: error.message,
    });
    return;
  }

  const eventType = data?.eventType;
  const region = data?.region;

  if (eventType !== LocationGeofencingEventType.Enter && eventType !== LocationGeofencingEventType.Exit) return;

  const isEnter = eventType === LocationGeofencingEventType.Enter;
  console.log(
    `[GeofenceTask] ${isEnter ? 'ENTER' : 'EXIT'} event at ${Date.now()}` +
      (region ? ` (${region.identifier})` : ''),
  );

  await handleGeofenceTransition(isEnter);
}

TaskManager.defineTask(GEOFENCE_TASK, geofenceTaskExecutor);

async function remotePollTaskExecutor(): Promise<BackgroundTask.BackgroundTaskResult> {
  if (!(await shouldRemotePoll())) {
    return BackgroundTask.BackgroundTaskResult.Success;
  }

  console.log('[RemotePoll] Background telemetry check running...');
  try {
    await pollOnce(true);
  } catch (err: any) {
    const msg = err?.message ?? String(err);
    if (msg === 'AUTH_REQUIRED') {
      console.warn('[RemotePoll] Login required — skipping cycles until re-auth.');
      return BackgroundTask.BackgroundTaskResult.Success;
    }
    console.warn('[RemotePoll] Poll failed:', msg);
    return BackgroundTask.BackgroundTaskResult.Failed;
  }
  return BackgroundTask.BackgroundTaskResult.Success;
}

TaskManager.defineTask(GEOFENCE_REMOTE_POLL_TASK, remotePollTaskExecutor);

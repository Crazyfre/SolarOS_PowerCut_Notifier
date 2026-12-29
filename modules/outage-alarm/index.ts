import { requireOptionalNativeModule } from 'expo';

export interface OutageAlarmOptions {
  reason: string;
  sound: string;
  duration: number;
  noPopup?: boolean;
  triggerTime?: number;
}

export type InstallUpdateResult = 'STARTED' | 'PERMISSION_REQUIRED';

interface OutageAlarmModuleType {
  triggerAlarm(options: OutageAlarmOptions): void;
  stopAlarm(): void;
  isAlarmPlaying(): boolean;
  isIgnoringBatteryOptimizations(): boolean;
  canScheduleExactAlarms(): boolean;
  openExactAlarmSettings(): void;
  /** Stable OS boot counter; empty when unavailable. */
  getBootId(): string;
  canInstallPackages(): boolean;
  openInstallPermissionSettings(): void;
  getUpdateDownloadProgress(): number;
  clearUpdateCache(): void;
  downloadUpdateApk(url: string, version: string, expectedSha256: string): Promise<string>;
  installUpdateApk(apkPath: string): InstallUpdateResult;
}

const nativeModule = requireOptionalNativeModule<OutageAlarmModuleType>('OutageAlarm');
const unavailable = (): never => { throw new Error('Native alarms require an Android development or release build.'); };
const OutageAlarm: OutageAlarmModuleType = nativeModule ?? {
  triggerAlarm: unavailable,
  stopAlarm: () => {},
  isAlarmPlaying: () => false,
  isIgnoringBatteryOptimizations: unavailable,
  canScheduleExactAlarms: unavailable,
  openExactAlarmSettings: () => {},
  getBootId: () => '',
  canInstallPackages: () => false,
  openInstallPermissionSettings: () => {},
  getUpdateDownloadProgress: () => 0,
  clearUpdateCache: () => {},
  downloadUpdateApk: async () => {
    throw new Error('Automatic APK updates require an Android development or release build.');
  },
  installUpdateApk: () => {
    throw new Error('Automatic APK updates require an Android development or release build.');
  },
};
export default OutageAlarm;

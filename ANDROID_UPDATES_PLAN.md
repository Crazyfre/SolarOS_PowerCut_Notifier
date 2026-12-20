# Android 16 (API 36) & Android 17 (API 37) Update Plan

Baseline audited and updated on 2026-12-21 for SolarGuard `3.1.6-beta.3`:
- Expo `~57.0.4`, React Native `0.86.0`, React `19.2.3`
- App Gradle defaults (from RN `libs.versions.toml`): `compileSdk 36`, `targetSdk 36`, `minSdk 24`, `buildTools 36.0.0`, `AGP 8.12.0`, `Kotlin 2.1.20`, `NDK 27.1.12297006`, `Gradle 9.3.1`
- Priority: ensure all app functions (outage siren, background monitoring, geofencing, notifications, navigation, and native builds) work reliably on Android 16 and Android 17.

## Status Summary

- **[Done] P0 #1 — Outage Siren (`OutageAlarmService`) on Android 16 & Android 17:**
  - Upgraded `startForeground()` to `ServiceCompat.startForeground(..., FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK)`.
  - Added `android.permission.SCHEDULE_EXACT_ALARM` to `app.json` and `modules/outage-alarm/android/src/main/AndroidManifest.xml`, exposed `canScheduleExactAlarms()` / `openExactAlarmSettings()` in `OutageAlarmModule.kt` and `modules/outage-alarm/index.ts`, and added an **Exact Alarm Audio Access** row in `SettingsScreen.tsx` for Android 17's `USAGE_ALARM` background audio exemption.
  - Fixed restore-chime preemption race, double-audio consolidation (`sg_alarm_visual` / `sg_alarm_visual_no_popup`), `onlyAlarmNoPopup` native alarm channel (`solarguard_native_alarm_silent_v3`), and decoupled native siren firing from Expo notification scheduling errors.
- **[Done] P0 #2 — Native `outage-alarm` Gradle SDK Alignment:**
  - Updated `modules/outage-alarm/android/build.gradle` to inherit `rootProject.ext` (`compileSdk 36`, `minSdk 24`, `targetSdk 36`), upgraded `androidx.core:core-ktx` to `1.15.0`, and migrated `lintOptions` to `lint { abortOnError = false }`.
- **[Done] P0 #3 — Migrated `expo-background-fetch` to `expo-background-task`:**
  - Installed `expo-background-task@~57.0.24`, uninstalled deprecated `expo-background-fetch`, updated `app.json`, `src/services/remotePolling.ts` (15-minute `minimumInterval` in minutes), `src/services/geofenceTasks.ts` (`BackgroundTaskResult.Success` / `Failed`), and `tests/lifecycle.test.cjs`.
- **[Done] P0 #4 — Android 15/16/17 `dataSync` Boot-Start Guard:**
  - Guarded `ForegroundServiceManager.startService('boot')` on API 35+ in `src/services/foregroundService.ts` so non-geofenced (`dataSync`) mode arms WorkManager remote polling instead of throwing `ForegroundServiceStartNotAllowedException`.
  - *Remaining upstream watch item:* `@notifee/react-native@9.1.8` still ships the 2021 prebuilt AAR without `Service.onTimeout(int, int)`. The `5.5h` rolling self-limiter in `dataSyncBudgetStore.ts` remains the active safety margin until Notifee ships `onTimeout` support (or a custom native service replaces Notifee's FGS).
- **[Done] P1 #5 — Refreshed Local `android/` Prebuild for Predictive Back:**
  - Re-ran `npx expo prebuild --platform android --clean --no-install`; `android/app/src/main/AndroidManifest.xml` now has `android:enableOnBackInvokedCallback="true"` and `SCHEDULE_EXACT_ALARM`.
- **[Done] P1 #6 & #7 — Large-Screen & Edge-to-Edge Safe-Area Hardening:**
  - Confirmed zero static `Dimensions.get('window')` calls across `src/` (`PowerFlowDiagram` already uses `useWindowDimensions()`).
  - Updated `ScreenHeader.tsx` (`edges={['top', 'left', 'right']}`) and added horizontal safe-area insets (`insets.left` / `insets.right`) to `DashboardScreen.tsx` and `AnalyticsScreen.tsx` for landscape/foldable/split-screen cutouts.
- **[Done] P2 #8 — CI 16 KB ELF Page-Size Alignment Verification:**
  - Added `Verify 16 KB ELF page alignment` to `.github/workflows/build.yml` to validate every `arm64-v8a` / `x86_64` `.so` in the built APK before upload/release.
- **[Not Needed Today] P2 #9 — Android 17 `ACCESS_LOCAL_NETWORK`:**
  - Production uses cloud HTTPS (`https://eu1.solaros.com`); only required if local-LAN inverter polling is added when targeting API 37.

## Remaining Device Verification Checklist
- Build release/dev APK with Gradle (`./gradlew assembleRelease`) to compile and verify the updated Kotlin module (`OutageAlarmModule.kt`, `OutageAlarmService.kt`, `build.gradle`).
- Verify on Android 16 / 17 device:
  - Power-cut siren fires with screen locked / backgrounded (with Exact Alarm Audio Access enabled) and no double-audio with Expo notifications.
  - Grid restore cleanly replaces an active siren with the 5s chime.
  - Predictive Back works in both gesture and 3-button long-press modes.
  - Landscape / split-screen resizing on large screens (`sw >= 600dp`) has no clipped headers or controls.

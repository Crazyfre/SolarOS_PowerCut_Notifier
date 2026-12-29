package com.solarguard.alarm

import android.app.AlarmManager
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.PowerManager
import android.provider.Settings
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import expo.modules.kotlin.records.Field
import expo.modules.kotlin.records.Record

class TriggerOptions : Record {
  @Field
  val reason: String = ""

  @Field
  val sound: String = ""

  @Field
  val duration: Int = 10

  @Field
  val noPopup: Boolean = false

  @Field
  val triggerTime: Long = 0L
}

class OutageAlarmModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("OutageAlarm")

    Function("triggerAlarm") { options: TriggerOptions ->
      val now = System.currentTimeMillis()
      val threadName = Thread.currentThread().name
      val bridgeLatency = now - options.triggerTime
      android.util.Log.d("SolarGuardAlarm", "[NativeModule] triggerAlarm called on thread: $threadName. Time since JS trigger: ${bridgeLatency}ms")
      appContext.reactContext?.let { context ->
        OutageAlarmService.start(
          context,
          options.reason,
          options.sound,
          options.duration,
          options.triggerTime,
          options.noPopup
        )
      }
    }

    Function("stopAlarm") {
      appContext.reactContext?.let { context ->
        OutageAlarmService.stop(context)
      }
    }

    Function("isAlarmPlaying") {
      OutageAlarmService.isPlaying
    }

    Function("isIgnoringBatteryOptimizations") {
      val context = appContext.reactContext ?: return@Function false
      val powerManager = context.getSystemService(Context.POWER_SERVICE) as PowerManager
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
        powerManager.isIgnoringBatteryOptimizations(context.packageName)
      } else {
        true
      }
    }

    Function("canScheduleExactAlarms") {
      val context = appContext.reactContext ?: return@Function false
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
        val alarmManager = context.getSystemService(Context.ALARM_SERVICE) as AlarmManager
        alarmManager.canScheduleExactAlarms()
      } else {
        true
      }
    }

    Function("openExactAlarmSettings") {
      val context = appContext.reactContext
      if (context != null && Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
        try {
          val intent = Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM).apply {
            data = Uri.parse("package:${context.packageName}")
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
          }
          context.startActivity(intent)
        } catch (e: Exception) {
          try {
            val fallback = Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS).apply {
              data = Uri.parse("package:${context.packageName}")
              addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            context.startActivity(fallback)
          } catch (fallbackError: Exception) {
            // No activity available to handle settings intent
          }
        }
      }
    }

    Function("getBootId") {
      // The boot counter is stable across clock corrections and process
      // restarts. wallClock - elapsedRealtime can vary by milliseconds and
      // was incorrectly resetting the fence on ordinary app launches.
      val context = appContext.reactContext ?: return@Function ""
      try {
        android.provider.Settings.Global.getInt(
          context.contentResolver,
          android.provider.Settings.Global.BOOT_COUNT
        ).toString()
      } catch (_: Exception) {
        ""
      }
    }

    Function("canInstallPackages") {
      val context = appContext.reactContext
      if (context != null) AppUpdater.canInstallPackages(context) else false
    }

    Function("openInstallPermissionSettings") {
      appContext.reactContext?.let { context ->
        AppUpdater.openInstallPermissionSettings(context)
      }
    }

    Function("getUpdateDownloadProgress") {
      AppUpdater.getProgress()
    }

    Function("clearUpdateCache") {
      appContext.reactContext?.let { context ->
        AppUpdater.clearCache(context)
      }
    }

    AsyncFunction("downloadUpdateApk") { url: String, version: String, expectedSha256: String ->
      val context = appContext.reactContext
        ?: throw IllegalStateException("React context is unavailable.")
      AppUpdater.downloadApk(context, url, version, expectedSha256)
    }

    Function("installUpdateApk") { apkPath: String ->
      val context = appContext.reactContext
        ?: throw IllegalStateException("React context is unavailable.")
      AppUpdater.installApk(context, apkPath)
    }
  }
}

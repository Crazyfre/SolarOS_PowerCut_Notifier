package com.solarguard.alarm

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.os.PowerManager
import android.content.pm.ServiceInfo
import android.util.Log
import androidx.core.app.NotificationCompat
import androidx.core.app.ServiceCompat
import androidx.core.content.ContextCompat

enum class AlarmState {
    IDLE,
    STARTING,
    PLAYING,
    STOPPING
}

class OutageAlarmService : Service() {

    private var alarmPlayer: AlarmPlayer? = null
    private var wakeLock: PowerManager.WakeLock? = null
    private val handler = Handler(Looper.getMainLooper())
    private var stopRunnable: Runnable? = null

    companion object {
        private const val TAG = "SolarGuardAlarm"
        private const val NOTIFICATION_ID = 9110
        private const val CHANNEL_ID = "solarguard_native_alarm_channel_v3"
        private const val CHANNEL_NAME = "SolarGuard Native Alarms"
        private const val SILENT_CHANNEL_ID = "solarguard_native_alarm_silent_v3"
        private const val SILENT_CHANNEL_NAME = "SolarGuard Native Alarms (No Popup)"
        
        const val ACTION_START = "com.solarguard.alarm.ACTION_START"
        const val ACTION_STOP = "com.solarguard.alarm.ACTION_STOP"
        
        const val EXTRA_REASON = "extra_reason"
        const val EXTRA_SOUND_NAME = "extra_sound_name"
        const val EXTRA_DURATION = "extra_duration"
        const val EXTRA_NO_POPUP = "extra_no_popup"

        private const val COOLDOWN_MS = 60000L

        @Volatile
        var currentState: AlarmState = AlarmState.IDLE
            private set

        @Volatile
        private var lastTriggerTime: Long = 0

        val isPlaying: Boolean
            get() = currentState == AlarmState.PLAYING

        const val EXTRA_TRIGGER_TIME = "extra_trigger_time"

        fun start(
            context: Context,
            reason: String,
            soundName: String,
            durationSeconds: Int,
            triggerTime: Long,
            noPopup: Boolean = false
        ) {
            val now = System.currentTimeMillis()
            val isRestore = reason == "GRID_RESTORED"

            // Allow GRID_RESTORED to preempt/replace an active outage siren
            // directly inside the running service instead of racing stop -> start.
            if (!isRestore && currentState != AlarmState.IDLE) {
                Log.d(TAG, "[Alarm Ignored] Reason: Already Running (State: $currentState)")
                return
            }

            if (!isRestore && now - lastTriggerTime < COOLDOWN_MS) {
                val elapsed = now - lastTriggerTime
                Log.d(TAG, "[Alarm Ignored] Reason: Cooldown Active (Elapsed: ${elapsed / 1000}s / ${COOLDOWN_MS / 1000}s)")
                return
            }

            lastTriggerTime = now

            val intent = Intent(context, OutageAlarmService::class.java).apply {
                action = ACTION_START
                putExtra(EXTRA_REASON, reason)
                putExtra(EXTRA_SOUND_NAME, soundName)
                putExtra(EXTRA_DURATION, durationSeconds)
                putExtra(EXTRA_TRIGGER_TIME, triggerTime)
                putExtra(EXTRA_NO_POPUP, noPopup)
            }

            // Use startForegroundService so this works when invoked from any
            // context (including background / geofence headless task execution).
            // The service MUST call startForeground() within 5 seconds — done
            // at the top of onStartCommand via showNotification().
            try {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    context.startForegroundService(intent)
                } else {
                    context.startService(intent)
                }
            } catch (e: Exception) {
                // ForegroundServiceStartNotAllowedException (Android 12+) or
                // process-capacity issues: log loudly — siren is lost this round.
                Log.e(TAG, "[Alarm Failed] Could not start alarm service: ${e.message}")
            }
        }

        fun stop(context: Context) {
            try {
                Log.d(TAG, "[Alarm Dismissed] Stop requested.")
                val intent = Intent(context, OutageAlarmService::class.java)
                context.stopService(intent)
            } catch (e: Exception) {
                Log.e(TAG, "Failed to stop OutageAlarmService", e)
            }
        }
    }

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        val entryTime = System.currentTimeMillis()
        val threadName = Thread.currentThread().name
        val action = intent?.action

        val noPopup = intent?.getBooleanExtra(EXTRA_NO_POPUP, false) ?: false

        // If we were started via startForegroundService we MUST promote to
        // foreground within ~5s regardless of the action, or the system
        // crashes the app with ForegroundServiceDidNotStartInTimeException.
        // Promote first for every path, then branch on the action.
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            try {
                val fgsType = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK
                } else {
                    0
                }
                ServiceCompat.startForeground(this, NOTIFICATION_ID, buildNotification(noPopup), fgsType)
            } catch (e: Exception) {
                Log.e(TAG, "startForeground failed — stopping to avoid ANR/crash", e)
                stopSelf()
                return START_NOT_STICKY
            }
        }

        if (action == null) {
            Log.w(TAG, "[Unexpected Shutdown/Restart] Service started with null intent or action. Shutting down service.")
            shutdown()
            return START_NOT_STICKY
        }

        if (action == ACTION_STOP) {
            Log.d(TAG, "[Alarm Dismissed] Stop action requested on thread: $threadName.")
            shutdown()
            return START_NOT_STICKY
        }

        if (action == ACTION_START) {
            val reason = intent.getStringExtra(EXTRA_REASON) ?: "Unknown"
            val soundName = intent.getStringExtra(EXTRA_SOUND_NAME) ?: "alarm"
            val durationSeconds = intent.getIntExtra(EXTRA_DURATION, 10)
            val triggerTime = intent.getLongExtra(EXTRA_TRIGGER_TIME, 0L)

            val latency = entryTime - triggerTime
            Log.d(TAG, "[Service] onStartCommand entered on thread: $threadName. Time since JS trigger: ${latency}ms")

            // Cancel any previous auto-stop timer and wake lock before replacing playback.
            stopRunnable?.let { handler.removeCallbacks(it) }
            stopRunnable = null
            releaseWakeLock()

            currentState = AlarmState.STARTING
            Log.d(TAG, "[Alarm Triggered] Reason: $reason, Sound: $soundName, Duration: ${durationSeconds}s")

            val player = AlarmPlayer.getInstance(applicationContext)
            val success = player.play(soundName, triggerTime)

            if (success) {
                alarmPlayer = player
                currentState = AlarmState.PLAYING
                acquireWakeLock(durationSeconds)
                scheduleAutoStop(durationSeconds)
            } else {
                Log.e(TAG, "[Alarm Failed] Failed to initiate audio playback.")
                shutdown()
            }
        } else {
            Log.w(TAG, "[Invalid Intent Received] Unknown action: $action. Shutting down service.")
            shutdown()
        }

        return START_NOT_STICKY
    }

    private fun acquireWakeLock(durationSeconds: Int) {
        try {
            val powerManager = getSystemService(Context.POWER_SERVICE) as PowerManager
            val timeoutMs = (durationSeconds + 5) * 1000L
            wakeLock = powerManager.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "SolarGuard::AlarmWakeLock").apply {
                acquire(timeoutMs)
            }
        } catch (e: Exception) {
            Log.e(TAG, "Failed to acquire WakeLock", e)
        }
    }

    private fun releaseWakeLock() {
        try {
            wakeLock?.apply {
                if (isHeld) {
                    release()
                }
            }
        } catch (e: Exception) {
            Log.e(TAG, "Failed to release WakeLock", e)
        } finally {
            wakeLock = null
        }
    }

    private fun buildNotification(noPopup: Boolean = false): Notification {
        createNotificationChannels()

        val dismissIntent = Intent(this, OutageAlarmService::class.java).apply {
            action = ACTION_STOP
        }
        val dismissPendingIntent = PendingIntent.getService(
            this,
            0,
            dismissIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        val packageName = packageName
        val launchIntent = packageManager.getLaunchIntentForPackage(packageName)
        val contentPendingIntent = launchIntent?.let {
            PendingIntent.getActivity(
                this,
                1,
                it,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )
        }

        val channelId = if (noPopup) SILENT_CHANNEL_ID else CHANNEL_ID
        val priority = if (noPopup) NotificationCompat.PRIORITY_DEFAULT else NotificationCompat.PRIORITY_MAX

        return NotificationCompat.Builder(this, channelId)
            .setContentTitle("🚨 SolarGuard Critical Alarm")
            .setContentText("Emergency outage event detected!")
            .setSmallIcon(resources.getIdentifier("notification_icon", "drawable", packageName).let {
                if (it != 0) it else android.R.drawable.ic_lock_idle_alarm
            })
            .setPriority(priority)
            .setCategory(NotificationCompat.CATEGORY_ALARM)
            .setOngoing(true)
            .setAutoCancel(false)
            .setContentIntent(contentPendingIntent)
            .addAction(
                android.R.drawable.ic_menu_close_clear_cancel,
                "Dismiss Alarm",
                dismissPendingIntent
            )
            .build()
    }

    private fun createNotificationChannels() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val manager = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager

            val popupChannel = NotificationChannel(
                CHANNEL_ID,
                CHANNEL_NAME,
                NotificationManager.IMPORTANCE_HIGH
            ).apply {
                description = "Emergency alarms for SolarGuard power cuts"
                setSound(null, null)
                enableVibration(true)
                vibrationPattern = longArrayOf(0, 500, 250, 500)
            }
            manager.createNotificationChannel(popupChannel)

            val noPopupChannel = NotificationChannel(
                SILENT_CHANNEL_ID,
                SILENT_CHANNEL_NAME,
                NotificationManager.IMPORTANCE_DEFAULT
            ).apply {
                description = "Emergency alarms for SolarGuard without heads-up popup"
                setSound(null, null)
                enableVibration(true)
                vibrationPattern = longArrayOf(0, 500, 250, 500)
            }
            manager.createNotificationChannel(noPopupChannel)
        }
    }

    private fun scheduleAutoStop(durationSeconds: Int) {
        stopRunnable?.let { handler.removeCallbacks(it) }

        val runnable = Runnable {
            Log.d(TAG, "[Alarm Auto-Stopped] Duration elapsed.")
            shutdown()
        }
        stopRunnable = runnable
        handler.postDelayed(runnable, durationSeconds * 1000L)
    }

    private fun shutdown() {
        // Never re-enter and never double-release; but ALWAYS tear down the
        // foreground promotion, even if no alarm was playing (e.g. a stop
        // action arrived first, or the service restarted with a null intent).
        if (currentState == AlarmState.STOPPING) {
            return
        }

        val wasPlaying = currentState == AlarmState.PLAYING
        currentState = AlarmState.STOPPING

        releaseWakeLock()

        if (wasPlaying) {
            try {
                alarmPlayer?.stop()
            } catch (e: Exception) {
                // Ignore
            }
        }
        alarmPlayer = null

        stopRunnable?.let { handler.removeCallbacks(it) }

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
            stopForeground(STOP_FOREGROUND_REMOVE)
        } else {
            @Suppress("DEPRECATION")
            stopForeground(true)
        }
        stopSelf()

        currentState = AlarmState.IDLE
    }

    override fun onDestroy() {
        Log.d(TAG, "[Alarm Service Destroyed]")
        shutdown()
        super.onDestroy()
    }
}

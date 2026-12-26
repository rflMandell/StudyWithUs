package __PACKAGE_NAME__.nativebridge

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.graphics.Color
import android.net.Uri
import android.os.Build
import android.os.IBinder
import androidx.core.app.NotificationCompat
import androidx.core.content.ContextCompat

class PomodoroForegroundService : Service() {
    companion object {
        const val CHANNEL_ID = "studywithus_pomodoro_ongoing"
        private const val CHANNEL_NAME = "Temporizador Pomodoro"
        private const val NOTIFICATION_ID = 4401

        const val ACTION_START_OR_UPDATE = "com.studywithus.app.action.POMODORO_START_OR_UPDATE"
        const val ACTION_STOP = "com.studywithus.app.action.POMODORO_STOP"

        const val EXTRA_PHASE = "phase"
        const val EXTRA_SUBJECT = "subject"
        const val EXTRA_COMMUNITY_NAME = "communityName"
        const val EXTRA_END_AT_MS = "endAtMs"
        const val EXTRA_IS_PAUSED = "isPaused"
        const val EXTRA_PAUSED_REMAINING_SECONDS = "pausedRemainingSeconds"

        private const val BRAND_PURPLE = "#7C3AED"

        fun startOrUpdate(
            context: Context,
            phase: String,
            subject: String,
            communityName: String,
            endAtMs: Long,
            isPaused: Boolean,
            pausedRemainingSeconds: Int
        ) {
            val intent = Intent(context, PomodoroForegroundService::class.java).apply {
                action = ACTION_START_OR_UPDATE
                putExtra(EXTRA_PHASE, phase)
                putExtra(EXTRA_SUBJECT, subject)
                putExtra(EXTRA_COMMUNITY_NAME, communityName)
                putExtra(EXTRA_END_AT_MS, endAtMs)
                putExtra(EXTRA_IS_PAUSED, isPaused)
                putExtra(EXTRA_PAUSED_REMAINING_SECONDS, pausedRemainingSeconds)
            }
            ContextCompat.startForegroundService(context, intent)
        }

        fun stop(context: Context) {
            val intent = Intent(context, PomodoroForegroundService::class.java).apply {
                action = ACTION_STOP
            }
            context.stopService(intent)
        }
    }

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onCreate() {
        super.onCreate()
        ensureNotificationChannel()
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        val action = intent?.action ?: ACTION_START_OR_UPDATE
        if (action == ACTION_STOP) {
            stopForeground(STOP_FOREGROUND_REMOVE)
            stopSelf()
            return START_NOT_STICKY
        }

        val phase = intent?.getStringExtra(EXTRA_PHASE) ?: "focus"
        val subject = intent?.getStringExtra(EXTRA_SUBJECT) ?: "Estudo focado"
        val communityName = intent?.getStringExtra(EXTRA_COMMUNITY_NAME) ?: "StudyWithUs"
        val endAtMs = intent?.getLongExtra(EXTRA_END_AT_MS, System.currentTimeMillis() + 1_500_000L)
            ?: (System.currentTimeMillis() + 1_500_000L)
        val isPaused = intent?.getBooleanExtra(EXTRA_IS_PAUSED, false) ?: false
        val pausedRemainingSeconds = (intent?.getIntExtra(EXTRA_PAUSED_REMAINING_SECONDS, 0) ?: 0)
            .coerceAtLeast(0)

        val notification = buildNotification(
            phase = phase,
            subject = subject,
            communityName = communityName,
            endAtMs = endAtMs,
            isPaused = isPaused,
            pausedRemainingSeconds = pausedRemainingSeconds
        )

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
            startForeground(
                NOTIFICATION_ID,
                notification,
                ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE
            )
        } else {
            startForeground(NOTIFICATION_ID, notification)
        }

        return START_STICKY
    }

    private fun ensureNotificationChannel() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
        val manager = getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager ?: return
        if (manager.getNotificationChannel(CHANNEL_ID) != null) return

        val channel = NotificationChannel(
            CHANNEL_ID,
            CHANNEL_NAME,
            NotificationManager.IMPORTANCE_LOW
        ).apply {
            description = "Mostra o tempo restante do Pomodoro em andamento."
            setShowBadge(false)
            enableLights(false)
            enableVibration(false)
        }
        manager.createNotificationChannel(channel)
    }

    private fun buildNotification(
        phase: String,
        subject: String,
        communityName: String,
        endAtMs: Long,
        isPaused: Boolean,
        pausedRemainingSeconds: Int
    ): Notification {
        val phaseLabel = when {
            isPaused -> "Pausado"
            phase.lowercase().contains("break") -> "Pausa"
            else -> "Foco"
        }

        val openIntent = Intent(Intent.ACTION_VIEW, Uri.parse(StudyWithUsWidgetStore.DEEP_LINK_POMODORO)).apply {
            flags = Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP
            `package` = packageName
        }

        val contentPendingIntent = PendingIntent.getActivity(
            this,
            0,
            openIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        val contentText = if (isPaused) {
            "$subject • ${formatSeconds(pausedRemainingSeconds)} restantes"
        } else {
            "$subject • $communityName"
        }

        val builder = NotificationCompat.Builder(this, CHANNEL_ID)
            .setSmallIcon(android.R.drawable.ic_lock_idle_alarm)
            .setContentTitle("$phaseLabel • StudyWithUs")
            .setContentText(contentText)
            .setColor(Color.parseColor(BRAND_PURPLE))
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .setSilent(true)
            .setCategory(NotificationCompat.CATEGORY_PROGRESS)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setContentIntent(contentPendingIntent)

        val now = System.currentTimeMillis()
        if (!isPaused && endAtMs > now) {
            builder
                .setWhen(endAtMs)
                .setShowWhen(true)
                .setUsesChronometer(true)
                .setChronometerCountDown(true)
        } else {
            builder
                .setShowWhen(false)
                .setUsesChronometer(false)
        }

        return builder.build()
    }

    private fun formatSeconds(rawSeconds: Int): String {
        val clamped = rawSeconds.coerceAtLeast(0)
        val minutes = clamped / 60
        val seconds = clamped % 60
        return "%02d:%02d".format(minutes, seconds)
    }
}

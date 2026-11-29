package com.omedvasi.lumeo

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.net.Uri
import android.os.Build
import android.os.IBinder
import android.util.Log
import androidx.core.app.NotificationCompat
import androidx.core.app.ServiceCompat
import java.util.Locale

class DownloadForegroundService : Service() {

    companion object {
        private const val TAG = "DownloadFgService"
        private const val CHANNEL_ID = "lumeo_downloads_fg"
        private const val NOTIFICATION_ID = 40192

        private const val ACTION_UPDATE = "com.omedvasi.lumeo.ACTION_DOWNLOAD_FG_UPDATE"
        private const val ACTION_STOP = "com.omedvasi.lumeo.ACTION_DOWNLOAD_FG_STOP"

        @Volatile private var lastPushAt = 0L

        fun cleanTitleFromUri(uri: Uri): String {
            val raw = uri.lastPathSegment ?: return "Offline video"
            val noExt = raw.replace(Regex("_\\d+\\.[a-zA-Z0-9]+$"), "")
                .replace(Regex("\\.[a-zA-Z0-9]+$"), "")
            val spaced = noExt.replace('_', ' ').trim()
            return if (spaced.isNotEmpty()) spaced.take(48) else "Offline video"
        }

        fun startOrUpdate(
            context: Context,
            title: String,
            downloadedBytes: Long,
            totalBytes: Long,
            speedBps: Double,
            force: Boolean = false,
        ) {
            val now = System.currentTimeMillis()
            if (!force && now - lastPushAt < 850L) return
            lastPushAt = now

            val intent = Intent(context, DownloadForegroundService::class.java).apply {
                action = ACTION_UPDATE
                putExtra("title", title)
                putExtra("downloaded", downloadedBytes)
                putExtra("total", totalBytes)
                putExtra("speed", speedBps)
            }
            try {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    context.startForegroundService(intent)
                } else {
                    context.startService(intent)
                }
            } catch (e: Exception) {
                Log.w(TAG, "Unable to start DownloadForegroundService: ${e.message}")
            }
        }

        fun stop(context: Context) {
            lastPushAt = 0L
            try {
                context.stopService(Intent(context, DownloadForegroundService::class.java))
            } catch (_: Exception) {}
        }
    }

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (intent?.action == ACTION_STOP) {
            stopForegroundCompat()
            stopSelf()
            return START_NOT_STICKY
        }

        val title = intent?.getStringExtra("title") ?: "Offline video"
        val downloaded = intent?.getLongExtra("downloaded", 0L) ?: 0L
        val total = intent?.getLongExtra("total", 0L) ?: 0L
        val speed = intent?.getDoubleExtra("speed", 0.0) ?: 0.0

        val notification = buildNotification(title, downloaded, total, speed)
        val typeMask = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC
        } else {
            0
        }
        try {
            ServiceCompat.startForeground(this, NOTIFICATION_ID, notification, typeMask)
        } catch (e: Exception) {
            Log.e(TAG, "startForeground failed: ${e.message}", e)
        }
        return START_NOT_STICKY
    }

    override fun onDestroy() {
        stopForegroundCompat()
        super.onDestroy()
    }

    private fun stopForegroundCompat() {
        try {
            ServiceCompat.stopForeground(this, ServiceCompat.STOP_FOREGROUND_REMOVE)
        } catch (_: Exception) {}
    }

    private fun ensureChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val nm = getSystemService(NotificationManager::class.java) ?: return
            if (nm.getNotificationChannel(CHANNEL_ID) == null) {
                val channel = NotificationChannel(
                    CHANNEL_ID,
                    "Offline Downloads",
                    NotificationManager.IMPORTANCE_LOW,
                ).apply {
                    description = "Shows progress for ongoing offline media downloads"
                    setShowBadge(false)
                    setSound(null, null)
                }
                nm.createNotificationChannel(channel)
            }
        }
    }

    private fun buildNotification(
        title: String,
        downloaded: Long,
        total: Long,
        speedBps: Double,
    ): Notification {
        ensureChannel()
        val launchIntent = packageManager.getLaunchIntentForPackage(packageName)?.apply {
            flags = Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP
        }
        val pendingFlags = PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        val contentIntent = if (launchIntent != null) {
            PendingIntent.getActivity(this, 102, launchIntent, pendingFlags)
        } else {
            null
        }

        val pct = if (total > 0L) {
            ((downloaded * 100.0) / total).toInt().coerceIn(0, 100)
        } else {
            0
        }
        val dlMb = String.format(Locale.US, "%.1f", downloaded / (1024.0 * 1024.0))
        val totalMb = String.format(Locale.US, "%.1f", total / (1024.0 * 1024.0))
        val mbps = String.format(Locale.US, "%.1f", speedBps / (1024.0 * 1024.0))

        val body = when {
            total > 0L && speedBps > 0.0 -> "$pct% · $dlMb / $totalMb MB · $mbps MB/s"
            total > 0L -> "$pct% · $dlMb / $totalMb MB"
            downloaded > 0L -> "$dlMb MB downloaded"
            else -> "Preparing offline download..."
        }

        val smallIconRes = resources.getIdentifier("ic_lumeo_notif", "drawable", packageName)
            .takeIf { it != 0 } ?: android.R.drawable.stat_sys_download

        val builder = NotificationCompat.Builder(this, CHANNEL_ID)
            .setSmallIcon(smallIconRes)
            .setColor(0xFFF59E0B.toInt())
            .setContentTitle("Downloading: $title")
            .setContentText(body)
            .setProgress(100, pct, total <= 0L)
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .setSilent(true)
            .setCategory(NotificationCompat.CATEGORY_PROGRESS)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)

        if (contentIntent != null) {
            builder.setContentIntent(contentIntent)
        }

        return builder.build()
    }
}

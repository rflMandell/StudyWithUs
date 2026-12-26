package __PACKAGE_NAME__.nativebridge

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.widget.RemoteViews
import __PACKAGE_NAME__.R

private object StudyWithUsWidgetRenderer {
    fun deepLinkPendingIntent(context: Context, uriString: String, requestCode: Int): PendingIntent {
        val intent = Intent(Intent.ACTION_VIEW, Uri.parse(uriString)).apply {
            flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
            `package` = context.packageName
        }
        return PendingIntent.getActivity(
            context,
            requestCode,
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
    }

    fun updateCompact(context: Context, manager: AppWidgetManager, widgetId: Int) {
        val snapshot = StudyWithUsWidgetStore.loadSnapshot(context)
        val views = RemoteViews(context.packageName, R.layout.widget_studywithus_compact)

        val unit = if (snapshot.currentStreak == 1) "dia" else "dias"
        views.setTextViewText(R.id.widget_streak_count, "${snapshot.currentStreak}")
        views.setTextViewText(R.id.widget_streak_unit, unit)
        views.setTextViewText(
            R.id.widget_goal_status,
            if (snapshot.dailyGoalCompleted) "Meta feita" else "${snapshot.todayStudyMinutes}/${snapshot.dailyGoalMinutes} min"
        )
        views.setOnClickPendingIntent(
            R.id.widget_compact_root,
            deepLinkPendingIntent(context, snapshot.pomodoroDeepLink, 1001)
        )

        manager.updateAppWidget(widgetId, views)
    }

    fun updateMedium(context: Context, manager: AppWidgetManager, widgetId: Int) {
        val snapshot = StudyWithUsWidgetStore.loadSnapshot(context)
        val views = RemoteViews(context.packageName, R.layout.widget_studywithus_medium)

        val unit = if (snapshot.currentStreak == 1) "dia" else "dias"
        views.setTextViewText(R.id.widget_streak_count, "${snapshot.currentStreak}")
        views.setTextViewText(R.id.widget_streak_unit, unit)
        views.setTextViewText(R.id.widget_greeting, "Olá, ${snapshot.userName}")
        views.setTextViewText(
            R.id.widget_minutes_summary,
            if (snapshot.dailyGoalCompleted) {
                "Meta diária concluída!"
            } else {
                "${snapshot.todayStudyMinutes} / ${snapshot.dailyGoalMinutes} min hoje"
            }
        )
        views.setProgressBar(R.id.widget_goal_progress, 100, snapshot.progressPercent, false)

        views.setOnClickPendingIntent(
            R.id.widget_medium_root,
            deepLinkPendingIntent(context, snapshot.homeDeepLink, 2000)
        )
        views.setOnClickPendingIntent(
            R.id.widget_btn_pomodoro,
            deepLinkPendingIntent(context, snapshot.pomodoroDeepLink, 2001)
        )
        views.setOnClickPendingIntent(
            R.id.widget_btn_checkin,
            deepLinkPendingIntent(context, snapshot.checkinDeepLink, 2002)
        )

        manager.updateAppWidget(widgetId, views)
    }

    fun broadcastReloadAll(context: Context) {
        val manager = AppWidgetManager.getInstance(context)
        val providers = listOf(
            StudyWithUsCompactWidgetProvider::class.java,
            StudyWithUsMediumWidgetProvider::class.java
        )
        for (provider in providers) {
            val component = ComponentName(context, provider)
            val ids = manager.getAppWidgetIds(component)
            if (ids.isNotEmpty()) {
                val intent = Intent(context, provider).apply {
                    action = AppWidgetManager.ACTION_APPWIDGET_UPDATE
                    putExtra(AppWidgetManager.EXTRA_APPWIDGET_IDS, ids)
                }
                context.sendBroadcast(intent)
            }
        }
    }
}

class StudyWithUsCompactWidgetProvider : AppWidgetProvider() {
    override fun onUpdate(
        context: Context,
        appWidgetManager: AppWidgetManager,
        appWidgetIds: IntArray
    ) {
        for (widgetId in appWidgetIds) {
            StudyWithUsWidgetRenderer.updateCompact(context, appWidgetManager, widgetId)
        }
    }
}

class StudyWithUsMediumWidgetProvider : AppWidgetProvider() {
    override fun onUpdate(
        context: Context,
        appWidgetManager: AppWidgetManager,
        appWidgetIds: IntArray
    ) {
        for (widgetId in appWidgetIds) {
            StudyWithUsWidgetRenderer.updateMedium(context, appWidgetManager, widgetId)
        }
    }
}

object StudyWithUsWidgetsReloader {
    fun reloadAll(context: Context) {
        StudyWithUsWidgetRenderer.broadcastReloadAll(context)
    }
}

package __PACKAGE_NAME__.nativebridge

import android.content.Context
import android.content.SharedPreferences
import org.json.JSONObject

data class WidgetSnapshotData(
    val version: Int = 1,
    val updatedAt: String = "",
    val userName: String = "Estudante",
    val currentStreak: Int = 0,
    val longestStreak: Int = 0,
    val dailyGoalCompleted: Boolean = false,
    val todayStudyMinutes: Int = 0,
    val dailyGoalMinutes: Int = 30,
    val pomodoroDeepLink: String = StudyWithUsWidgetStore.DEEP_LINK_POMODORO,
    val checkinDeepLink: String = StudyWithUsWidgetStore.DEEP_LINK_CHECKIN,
    val homeDeepLink: String = StudyWithUsWidgetStore.DEEP_LINK_HOME
) {
    val progressPercent: Int
        get() {
            val safeGoal = if (dailyGoalMinutes > 0) dailyGoalMinutes else 30
            return ((todayStudyMinutes.coerceAtLeast(0).toDouble() / safeGoal.toDouble()) * 100.0)
                .toInt()
                .coerceIn(0, 100)
        }
}

object StudyWithUsWidgetStore {
    const val PREFS_NAME = "studywithus_widget_prefs"
    const val SNAPSHOT_KEY = "swu_widget_snapshot_v1"

    const val DEEP_LINK_POMODORO = "studywithus://pomodoro"
    const val DEEP_LINK_CHECKIN = "studywithus://checkin"
    const val DEEP_LINK_HOME = "studywithus://"

    private fun prefs(context: Context): SharedPreferences =
        context.applicationContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)

    fun saveSnapshotJson(context: Context, jsonString: String) {
        prefs(context)
            .edit()
            .putString(SNAPSHOT_KEY, jsonString)
            .apply()
    }

    fun readSnapshotJson(context: Context): String? =
        prefs(context).getString(SNAPSHOT_KEY, null)

    fun loadSnapshot(context: Context): WidgetSnapshotData {
        val raw = readSnapshotJson(context) ?: return WidgetSnapshotData()
        return parseSnapshot(raw)
    }

    fun parseSnapshot(jsonString: String): WidgetSnapshotData {
        return try {
            val obj = JSONObject(jsonString)
            val deepLinks = obj.optJSONObject("deepLinks")
            WidgetSnapshotData(
                version = obj.optInt("version", 1),
                updatedAt = obj.optString("updatedAt", ""),
                userName = obj.optString("userName", "Estudante").ifBlank { "Estudante" },
                currentStreak = obj.optInt("currentStreak", 0).coerceAtLeast(0),
                longestStreak = obj.optInt("longestStreak", 0).coerceAtLeast(0),
                dailyGoalCompleted = obj.optBoolean("dailyGoalCompleted", false),
                todayStudyMinutes = obj.optInt("todayStudyMinutes", 0).coerceAtLeast(0),
                dailyGoalMinutes = obj.optInt("dailyGoalMinutes", 30).coerceAtLeast(1),
                pomodoroDeepLink = deepLinks?.optString("pomodoro", DEEP_LINK_POMODORO)
                    ?.ifBlank { DEEP_LINK_POMODORO } ?: DEEP_LINK_POMODORO,
                checkinDeepLink = deepLinks?.optString("checkin", DEEP_LINK_CHECKIN)
                    ?.ifBlank { DEEP_LINK_CHECKIN } ?: DEEP_LINK_CHECKIN,
                homeDeepLink = deepLinks?.optString("home", DEEP_LINK_HOME)
                    ?.ifBlank { DEEP_LINK_HOME } ?: DEEP_LINK_HOME
            )
        } catch (_: Exception) {
            WidgetSnapshotData()
        }
    }
}

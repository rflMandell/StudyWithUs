package __PACKAGE_NAME__.nativebridge

import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.bridge.ReadableMap

class StudyWithUsNativeModule(
    reactContext: ReactApplicationContext
) : ReactContextBaseJavaModule(reactContext) {

    override fun getName(): String = "StudyWithUsNative"

    @ReactMethod
    fun startAndroidForegroundTimer(payload: ReadableMap, promise: Promise) {
        dispatchForegroundTimer(payload, promise)
    }

    @ReactMethod
    fun updateAndroidForegroundTimer(payload: ReadableMap, promise: Promise) {
        dispatchForegroundTimer(payload, promise)
    }

    @ReactMethod
    fun stopAndroidForegroundTimer(promise: Promise) {
        try {
            PomodoroForegroundService.stop(reactApplicationContext)
            promise.resolve(true)
        } catch (error: Exception) {
            promise.reject("FOREGROUND_SERVICE_STOP_FAILED", error.message, error)
        }
    }

    @ReactMethod
    fun syncWidgetData(jsonString: String, promise: Promise) {
        try {
            if (jsonString.isBlank()) {
                promise.reject("WIDGET_INVALID_PAYLOAD", "Widget snapshot JSON cannot be empty.")
                return
            }
            StudyWithUsWidgetStore.saveSnapshotJson(reactApplicationContext, jsonString)
            StudyWithUsWidgetsReloader.reloadAll(reactApplicationContext)
            promise.resolve(true)
        } catch (error: Exception) {
            promise.reject("WIDGET_SYNC_FAILED", error.message, error)
        }
    }

    @ReactMethod
    fun reloadWidgets(promise: Promise) {
        try {
            StudyWithUsWidgetsReloader.reloadAll(reactApplicationContext)
            promise.resolve(true)
        } catch (error: Exception) {
            promise.reject("WIDGET_RELOAD_FAILED", error.message, error)
        }
    }

    private fun dispatchForegroundTimer(payload: ReadableMap, promise: Promise) {
        try {
            val phase = if (payload.hasKey("phase") && !payload.isNull("phase")) {
                payload.getString("phase") ?: "focus"
            } else {
                "focus"
            }
            val subject = if (payload.hasKey("subject") && !payload.isNull("subject")) {
                payload.getString("subject") ?: "Estudo focado"
            } else {
                "Estudo focado"
            }
            val communityName = if (payload.hasKey("communityName") && !payload.isNull("communityName")) {
                payload.getString("communityName") ?: "StudyWithUs"
            } else {
                "StudyWithUs"
            }
            val endAtMs = if (payload.hasKey("endAtMs") && !payload.isNull("endAtMs")) {
                payload.getDouble("endAtMs").toLong()
            } else {
                System.currentTimeMillis() + 1_500_000L
            }
            val isPaused = payload.hasKey("isPaused") && !payload.isNull("isPaused") && payload.getBoolean("isPaused")
            val pausedRemainingSeconds = if (
                payload.hasKey("pausedRemainingSeconds") && !payload.isNull("pausedRemainingSeconds")
            ) {
                payload.getInt("pausedRemainingSeconds")
            } else {
                0
            }

            PomodoroForegroundService.startOrUpdate(
                context = reactApplicationContext,
                phase = phase,
                subject = subject,
                communityName = communityName,
                endAtMs = endAtMs,
                isPaused = isPaused,
                pausedRemainingSeconds = pausedRemainingSeconds
            )
            promise.resolve(true)
        } catch (error: Exception) {
            promise.reject("FOREGROUND_SERVICE_START_FAILED", error.message, error)
        }
    }
}

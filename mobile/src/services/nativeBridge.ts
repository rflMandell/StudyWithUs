import { NativeModules, Platform } from 'react-native';

export const IOS_APP_GROUP = 'group.com.studywithus.app';
export const ANDROID_WIDGET_PREFS = 'studywithus_widget_prefs';
export const WIDGET_SNAPSHOT_KEY = 'swu_widget_snapshot_v1';

export type NativePomodoroPhase = 'focus' | 'shortBreak' | 'longBreak';
export type NativePomodoroStatus = 'idle' | 'running' | 'paused' | 'completed';

export interface LiveActivityPayload {
  phase: NativePomodoroPhase;
  startedAtMs: number;
  endAtMs: number;
  totalSeconds: number;
  isPaused: boolean;
  pausedRemainingSeconds: number;
  subject: string | null;
  communityName: string | null;
}

export interface AndroidForegroundTimerPayload {
  title: string;
  body: string;
  phase: NativePomodoroPhase;
  endAtMs: number;
  remainingSeconds: number;
  isPaused: boolean;
  deepLinkUrl: string;
}

export interface StartLiveActivityResult {
  supported: boolean;
  activityId: string | null;
}

export interface WidgetSnapshotPayload {
  version: 1;
  updatedAt: string;
  userName: string;
  currentStreak: number;
  longestStreak: number;
  dailyGoalCompleted: boolean;
  todayStudyMinutes: number;
  dailyGoalMinutes: number;
  activePomodoro: {
    phase: NativePomodoroPhase;
    status: NativePomodoroStatus;
    endAt: string | null;
    remainingSeconds: number;
    subject: string | null;
  } | null;
  deepLinks: {
    pomodoro: 'studywithus://pomodoro';
    checkin: 'studywithus://checkin';
    home: 'studywithus://';
  };
}

interface RawStartLiveActivityResponse {
  supported?: boolean;
  activityId?: string | null;
}

interface StudyWithUsNativeModule {
  startPomodoroLiveActivity?: (
    payload: LiveActivityPayload
  ) => Promise<string | null | undefined | RawStartLiveActivityResponse>;
  startLiveActivity?: (
    payload: LiveActivityPayload
  ) => Promise<string | null | undefined | RawStartLiveActivityResponse>;
  updatePomodoroLiveActivity?: (
    activityId: string | null,
    payload: LiveActivityPayload
  ) => Promise<boolean | void>;
  updateLiveActivity?: (
    activityId: string | null,
    payload: LiveActivityPayload
  ) => Promise<boolean | void>;
  stopPomodoroLiveActivity?: (activityId: string | null) => Promise<boolean | void>;
  endLiveActivity?: (activityId: string | null) => Promise<boolean | void>;
  startAndroidForegroundTimer?: (
    payload: AndroidForegroundTimerPayload
  ) => Promise<boolean | void>;
  updateAndroidForegroundTimer?: (
    payload: AndroidForegroundTimerPayload
  ) => Promise<boolean | void>;
  stopAndroidForegroundTimer?: () => Promise<boolean | void>;
  syncWidgetSnapshot?: (jsonPayload: string) => Promise<boolean | void>;
  syncWidgetData?: (jsonPayload: string) => Promise<boolean | void>;
  reloadWidgets?: () => Promise<boolean | void>;
}

function getNativeModule(): StudyWithUsNativeModule | null {
  if (Platform.OS !== 'ios' && Platform.OS !== 'android') {
    return null;
  }
  const modules = NativeModules as Record<string, unknown>;
  const candidate = modules.StudyWithUsNative;
  if (typeof candidate !== 'object' || candidate === null) {
    return null;
  }
  return candidate as StudyWithUsNativeModule;
}

export function isNativeBridgeAvailable(): boolean {
  return getNativeModule() !== null;
}

export async function startPomodoroLiveActivity(
  payload: LiveActivityPayload
): Promise<StartLiveActivityResult> {
  if (Platform.OS !== 'ios') {
    return { supported: false, activityId: null };
  }
  const bridge = getNativeModule();
  const startFn =
    typeof bridge?.startPomodoroLiveActivity === 'function'
      ? bridge.startPomodoroLiveActivity
      : typeof bridge?.startLiveActivity === 'function'
        ? bridge.startLiveActivity
        : null;
  if (!bridge || !startFn) {
    return { supported: false, activityId: null };
  }
  try {
    const result = await startFn.call(bridge, payload);
    if (typeof result === 'string') {
      const trimmed = result.trim();
      return {
        supported: true,
        activityId: trimmed.length > 0 ? trimmed : null,
      };
    }
    if (typeof result === 'object' && result !== null) {
      const rawId = typeof result.activityId === 'string' ? result.activityId.trim() : '';
      return {
        supported: result.supported ?? true,
        activityId: rawId.length > 0 ? rawId : null,
      };
    }
    return { supported: true, activityId: null };
  } catch {
    return { supported: false, activityId: null };
  }
}

export async function updatePomodoroLiveActivity(
  activityId: string | null,
  payload: LiveActivityPayload
): Promise<boolean> {
  if (Platform.OS !== 'ios') {
    return false;
  }
  const bridge = getNativeModule();
  const updateFn =
    typeof bridge?.updatePomodoroLiveActivity === 'function'
      ? bridge.updatePomodoroLiveActivity
      : typeof bridge?.updateLiveActivity === 'function'
        ? bridge.updateLiveActivity
        : null;
  if (!bridge || !updateFn) {
    return false;
  }
  try {
    const result = await updateFn.call(bridge, activityId, payload);
    return result !== false;
  } catch {
    return false;
  }
}

export async function stopPomodoroLiveActivity(
  activityId?: string | null
): Promise<boolean> {
  if (Platform.OS !== 'ios') {
    return false;
  }
  const bridge = getNativeModule();
  const stopFn =
    typeof bridge?.stopPomodoroLiveActivity === 'function'
      ? bridge.stopPomodoroLiveActivity
      : typeof bridge?.endLiveActivity === 'function'
        ? bridge.endLiveActivity
        : null;
  if (!bridge || !stopFn) {
    return false;
  }
  try {
    const result = await stopFn.call(bridge, activityId ?? null);
    return result !== false;
  } catch {
    return false;
  }
}

export async function startAndroidForegroundTimer(
  payload: AndroidForegroundTimerPayload
): Promise<boolean> {
  if (Platform.OS !== 'android') {
    return false;
  }
  const bridge = getNativeModule();
  if (!bridge || typeof bridge.startAndroidForegroundTimer !== 'function') {
    return false;
  }
  try {
    const result = await bridge.startAndroidForegroundTimer(payload);
    return result !== false;
  } catch {
    return false;
  }
}

export async function updateAndroidForegroundTimer(
  payload: AndroidForegroundTimerPayload
): Promise<boolean> {
  if (Platform.OS !== 'android') {
    return false;
  }
  const bridge = getNativeModule();
  if (!bridge || typeof bridge.updateAndroidForegroundTimer !== 'function') {
    return false;
  }
  try {
    const result = await bridge.updateAndroidForegroundTimer(payload);
    return result !== false;
  } catch {
    return false;
  }
}

export async function stopAndroidForegroundTimer(): Promise<boolean> {
  if (Platform.OS !== 'android') {
    return false;
  }
  const bridge = getNativeModule();
  if (!bridge || typeof bridge.stopAndroidForegroundTimer !== 'function') {
    return false;
  }
  try {
    const result = await bridge.stopAndroidForegroundTimer();
    return result !== false;
  } catch {
    return false;
  }
}

export async function syncNativeWidgetSnapshot(jsonPayload: string): Promise<boolean> {
  const bridge = getNativeModule();
  const syncFn =
    typeof bridge?.syncWidgetSnapshot === 'function'
      ? bridge.syncWidgetSnapshot
      : typeof bridge?.syncWidgetData === 'function'
        ? bridge.syncWidgetData
        : null;
  if (!bridge || !syncFn) {
    return false;
  }
  try {
    const result = await syncFn.call(bridge, jsonPayload);
    return result !== false;
  } catch {
    return false;
  }
}

export async function reloadNativeWidgets(): Promise<boolean> {
  const bridge = getNativeModule();
  if (!bridge || typeof bridge.reloadWidgets !== 'function') {
    return false;
  }
  try {
    const result = await bridge.reloadWidgets();
    return result !== false;
  } catch {
    return false;
  }
}

import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import type { Checkin, CreateCheckinData } from '@studywithus/shared/types';

import { extractApiError } from '@/services/authService';
import { createCheckin } from '@/services/checkinService';
import {
  startAndroidForegroundTimer,
  startPomodoroLiveActivity,
  stopAndroidForegroundTimer,
  stopPomodoroLiveActivity,
  updateAndroidForegroundTimer,
  updatePomodoroLiveActivity,
  type AndroidForegroundTimerPayload,
  type LiveActivityPayload,
} from '@/services/nativeBridge';
import type {
  EnqueueCheckinInput,
  OfflineQueueAuthorInput,
} from '@/services/offlineQueue';
import { appStorage, type KeyValueStore } from '@/storage/localStorage';

export const POMODORO_CONFIG_KEY = 'swu.pomodoro.config.v1';
export const POMODORO_STATE_KEY = 'swu.pomodoro.state.v1';
export const POMODORO_HISTORY_KEY = 'swu.pomodoro.history.v1';
export const POMODORO_ANDROID_CHANNEL_ID = 'studywithus_pomodoro';

const MAX_HISTORY_ENTRIES = 200;
const MIN_EARLY_COMPLETION_SECONDS = 60;

export type PomodoroPhase = 'focus' | 'shortBreak' | 'longBreak';
export type PomodoroStatus = 'idle' | 'running' | 'paused' | 'completed';
export type PomodoroPresetId = 'classic' | 'deep' | 'sprint' | 'custom';

export interface PomodoroConfig {
  focusMinutes: number;
  shortBreakMinutes: number;
  longBreakMinutes: number;
  cyclesBeforeLongBreak: number;
  autoStartBreak: boolean;
  hapticsEnabled: boolean;
}

export interface PomodoroPreset {
  id: Exclude<PomodoroPresetId, 'custom'>;
  label: string;
  description: string;
  config: Pick<
    PomodoroConfig,
    | 'focusMinutes'
    | 'shortBreakMinutes'
    | 'longBreakMinutes'
    | 'cyclesBeforeLongBreak'
  >;
}

export interface CompletedPomodoroSession {
  id: string;
  idempotencyKey: string;
  startedAt: number;
  completedAt: number;
  durationMinutes: number;
  subject: string | null;
  communityId: string | null;
  communityName: string | null;
  checkinPublished: boolean;
  checkinQueuedOffline: boolean;
}

export interface PomodoroState {
  phase: PomodoroPhase;
  status: PomodoroStatus;
  startedAt: number | null;
  endAt: number | null;
  durationSeconds: number;
  remainingSeconds: number;
  completedFocusCycles: number;
  subject: string;
  communityId: string | null;
  communityName: string | null;
  scheduledNotificationId: string | null;
  nativeActivityId: string | null;
  lastCompletedSession: CompletedPomodoroSession | null;
  updatedAt: number;
}

export interface PomodoroHistoryEntry {
  id: string;
  dateKey: string;
  durationMinutes: number;
  subject: string | null;
  communityId: string | null;
  completedAt: string;
}

export interface ReconcilePomodoroResult {
  state: PomodoroState;
  justCompleted: boolean;
  completedSession: CompletedPomodoroSession | null;
}

export interface SubmitPomodoroCheckinResult {
  status: 'published' | 'queued' | 'already_submitted' | 'error';
  checkin?: Checkin;
  error?: string;
}

export interface SubmitPomodoroCheckinDeps {
  isOnline: boolean;
  createCheckinFn?: typeof createCheckin;
  enqueueCheckinFn?: (input: EnqueueCheckinInput) => unknown;
  author: OfflineQueueAuthorInput;
}

export const DEFAULT_POMODORO_CONFIG: PomodoroConfig = {
  focusMinutes: 25,
  shortBreakMinutes: 5,
  longBreakMinutes: 15,
  cyclesBeforeLongBreak: 4,
  autoStartBreak: false,
  hapticsEnabled: true,
};

export const POMODORO_PRESETS: readonly PomodoroPreset[] = [
  {
    id: 'classic',
    label: 'Clássico 25/5',
    description: '25 min foco · 5 min pausa · 15 min longa',
    config: {
      focusMinutes: 25,
      shortBreakMinutes: 5,
      longBreakMinutes: 15,
      cyclesBeforeLongBreak: 4,
    },
  },
  {
    id: 'deep',
    label: 'Intenso 50/10',
    description: '50 min foco · 10 min pausa · 20 min longa',
    config: {
      focusMinutes: 50,
      shortBreakMinutes: 10,
      longBreakMinutes: 20,
      cyclesBeforeLongBreak: 3,
    },
  },
  {
    id: 'sprint',
    label: 'Sprint 15/3',
    description: '15 min foco · 3 min pausa · 10 min longa',
    config: {
      focusMinutes: 15,
      shortBreakMinutes: 3,
      longBreakMinutes: 10,
      cyclesBeforeLongBreak: 4,
    },
  },
] as const;

export const PHASE_LABELS: Record<PomodoroPhase, string> = {
  focus: 'Foco',
  shortBreak: 'Pausa curta',
  longBreak: 'Pausa longa',
};

function clampInt(value: unknown, fallback: number, min: number, max: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return fallback;
  }
  return Math.min(max, Math.max(min, Math.round(value)));
}

function isObjectRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isPomodoroPhase(value: unknown): value is PomodoroPhase {
  return value === 'focus' || value === 'shortBreak' || value === 'longBreak';
}

function isPomodoroStatus(value: unknown): value is PomodoroStatus {
  return (
    value === 'idle' ||
    value === 'running' ||
    value === 'paused' ||
    value === 'completed'
  );
}

function normalizeNullableString(value: unknown): string | null {
  if (typeof value !== 'string') {
    return null;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

export function normalizePomodoroConfig(
  input: Partial<PomodoroConfig>
): PomodoroConfig {
  return {
    focusMinutes: clampInt(
      input.focusMinutes,
      DEFAULT_POMODORO_CONFIG.focusMinutes,
      1,
      120
    ),
    shortBreakMinutes: clampInt(
      input.shortBreakMinutes,
      DEFAULT_POMODORO_CONFIG.shortBreakMinutes,
      1,
      30
    ),
    longBreakMinutes: clampInt(
      input.longBreakMinutes,
      DEFAULT_POMODORO_CONFIG.longBreakMinutes,
      5,
      60
    ),
    cyclesBeforeLongBreak: clampInt(
      input.cyclesBeforeLongBreak,
      DEFAULT_POMODORO_CONFIG.cyclesBeforeLongBreak,
      2,
      8
    ),
    autoStartBreak:
      typeof input.autoStartBreak === 'boolean'
        ? input.autoStartBreak
        : DEFAULT_POMODORO_CONFIG.autoStartBreak,
    hapticsEnabled:
      typeof input.hapticsEnabled === 'boolean'
        ? input.hapticsEnabled
        : DEFAULT_POMODORO_CONFIG.hapticsEnabled,
  };
}

export function getMatchingPresetId(config: PomodoroConfig): PomodoroPresetId {
  for (const preset of POMODORO_PRESETS) {
    if (
      config.focusMinutes === preset.config.focusMinutes &&
      config.shortBreakMinutes === preset.config.shortBreakMinutes &&
      config.longBreakMinutes === preset.config.longBreakMinutes &&
      config.cyclesBeforeLongBreak === preset.config.cyclesBeforeLongBreak
    ) {
      return preset.id;
    }
  }
  return 'custom';
}

export function getPhaseDurationSeconds(
  phase: PomodoroPhase,
  config: PomodoroConfig
): number {
  const normalized = normalizePomodoroConfig(config);
  if (phase === 'focus') {
    return normalized.focusMinutes * 60;
  }
  if (phase === 'shortBreak') {
    return normalized.shortBreakMinutes * 60;
  }
  return normalized.longBreakMinutes * 60;
}

export function getNextPhase(
  currentPhase: PomodoroPhase,
  completedFocusCycles: number,
  config: PomodoroConfig
): PomodoroPhase {
  if (currentPhase !== 'focus') {
    return 'focus';
  }
  const normalized = normalizePomodoroConfig(config);
  if (
    completedFocusCycles > 0 &&
    completedFocusCycles % normalized.cyclesBeforeLongBreak === 0
  ) {
    return 'longBreak';
  }
  return 'shortBreak';
}

export function createInitialPomodoroState(
  config: PomodoroConfig = DEFAULT_POMODORO_CONFIG,
  now = Date.now()
): PomodoroState {
  const durationSeconds = getPhaseDurationSeconds('focus', config);
  return {
    phase: 'focus',
    status: 'idle',
    startedAt: null,
    endAt: null,
    durationSeconds,
    remainingSeconds: durationSeconds,
    completedFocusCycles: 0,
    subject: '',
    communityId: null,
    communityName: null,
    scheduledNotificationId: null,
    nativeActivityId: null,
    lastCompletedSession: null,
    updatedAt: now,
  };
}

export function computeRemainingSeconds(
  state: PomodoroState,
  now = Date.now()
): number {
  if (state.status === 'completed') {
    return 0;
  }
  if (state.status === 'running' && state.endAt !== null) {
    return Math.max(0, Math.ceil((state.endAt - now) / 1000));
  }
  return Math.max(0, Math.round(state.remainingSeconds));
}

function buildCompletedSession(
  state: PomodoroState,
  startedAt: number,
  completedAt: number,
  durationMinutes: number
): CompletedPomodoroSession {
  const safeDurationMinutes = Math.max(1, Math.round(durationMinutes));
  const idempotencyKey = `pomodoro-${startedAt}-${safeDurationMinutes}`;
  return {
    id: idempotencyKey,
    idempotencyKey,
    startedAt,
    completedAt,
    durationMinutes: safeDurationMinutes,
    subject: normalizeNullableString(state.subject),
    communityId: state.communityId,
    communityName: state.communityName,
    checkinPublished: false,
    checkinQueuedOffline: false,
  };
}

export function reconcilePomodoroState(
  state: PomodoroState,
  _config: PomodoroConfig,
  now = Date.now()
): ReconcilePomodoroResult {
  if (state.status !== 'running' || state.endAt === null) {
    return {
      state,
      justCompleted: false,
      completedSession: null,
    };
  }

  if (now >= state.endAt) {
    const completedAt = state.endAt;
    const isFocus = state.phase === 'focus';
    const durationMinutes = Math.max(1, Math.round(state.durationSeconds / 60));
    const startedAt = state.startedAt ?? completedAt - state.durationSeconds * 1000;
    const completedSession = isFocus
      ? buildCompletedSession(state, startedAt, completedAt, durationMinutes)
      : null;

    const nextState: PomodoroState = {
      ...state,
      status: 'completed',
      endAt: null,
      remainingSeconds: 0,
      completedFocusCycles: isFocus
        ? state.completedFocusCycles + 1
        : state.completedFocusCycles,
      scheduledNotificationId: null,
      lastCompletedSession: completedSession ?? state.lastCompletedSession,
      updatedAt: now,
    };

    return {
      state: nextState,
      justCompleted: true,
      completedSession,
    };
  }

  const remainingSeconds = computeRemainingSeconds(state, now);
  if (remainingSeconds === state.remainingSeconds) {
    return {
      state,
      justCompleted: false,
      completedSession: null,
    };
  }

  return {
    state: {
      ...state,
      remainingSeconds,
    },
    justCompleted: false,
    completedSession: null,
  };
}

export function startPomodoroState(
  state: PomodoroState,
  config: PomodoroConfig,
  now = Date.now()
): PomodoroState {
  const durationSeconds = getPhaseDurationSeconds(state.phase, config);
  return {
    ...state,
    status: 'running',
    startedAt: now,
    endAt: now + durationSeconds * 1000,
    durationSeconds,
    remainingSeconds: durationSeconds,
    scheduledNotificationId: null,
    updatedAt: now,
  };
}

export function pausePomodoroState(
  state: PomodoroState,
  now = Date.now()
): PomodoroState {
  if (state.status !== 'running') {
    return state;
  }
  const remainingSeconds = computeRemainingSeconds(state, now);
  return {
    ...state,
    status: 'paused',
    endAt: null,
    remainingSeconds,
    scheduledNotificationId: null,
    updatedAt: now,
  };
}

export function resumePomodoroState(
  state: PomodoroState,
  now = Date.now()
): PomodoroState {
  if (state.status !== 'paused' || state.remainingSeconds <= 0) {
    return state;
  }
  const remainingSeconds = Math.max(1, Math.round(state.remainingSeconds));
  return {
    ...state,
    status: 'running',
    startedAt: state.startedAt ?? now,
    endAt: now + remainingSeconds * 1000,
    remainingSeconds,
    scheduledNotificationId: null,
    updatedAt: now,
  };
}

export function resetPomodoroState(
  state: PomodoroState,
  config: PomodoroConfig,
  now = Date.now()
): PomodoroState {
  const durationSeconds = getPhaseDurationSeconds(state.phase, config);
  return {
    ...state,
    status: 'idle',
    startedAt: null,
    endAt: null,
    durationSeconds,
    remainingSeconds: durationSeconds,
    scheduledNotificationId: null,
    updatedAt: now,
  };
}

export function switchPomodoroPhase(
  state: PomodoroState,
  nextPhase: PomodoroPhase,
  config: PomodoroConfig,
  now = Date.now()
): PomodoroState {
  const durationSeconds = getPhaseDurationSeconds(nextPhase, config);
  return {
    ...state,
    phase: nextPhase,
    status: 'idle',
    startedAt: null,
    endAt: null,
    durationSeconds,
    remainingSeconds: durationSeconds,
    scheduledNotificationId: null,
    updatedAt: now,
  };
}

export function completeCurrentFocusEarly(
  state: PomodoroState,
  _config: PomodoroConfig,
  now = Date.now()
): ReconcilePomodoroResult {
  if (
    state.phase !== 'focus' ||
    (state.status !== 'running' && state.status !== 'paused')
  ) {
    return {
      state,
      justCompleted: false,
      completedSession: null,
    };
  }

  const remaining = computeRemainingSeconds(state, now);
  const elapsedSeconds = Math.max(0, state.durationSeconds - remaining);
  if (elapsedSeconds < MIN_EARLY_COMPLETION_SECONDS) {
    return {
      state,
      justCompleted: false,
      completedSession: null,
    };
  }

  const durationMinutes = Math.max(1, Math.floor(elapsedSeconds / 60));
  const startedAt = state.startedAt ?? now - elapsedSeconds * 1000;
  const completedSession = buildCompletedSession(
    state,
    startedAt,
    now,
    durationMinutes
  );

  const nextState: PomodoroState = {
    ...state,
    status: 'completed',
    endAt: null,
    remainingSeconds: 0,
    completedFocusCycles: state.completedFocusCycles + 1,
    scheduledNotificationId: null,
    lastCompletedSession: completedSession,
    updatedAt: now,
  };

  return {
    state: nextState,
    justCompleted: true,
    completedSession,
  };
}

export function formatCountdown(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(Number.isFinite(totalSeconds) ? totalSeconds : 0));
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const seconds = safe % 60;
  const mm = String(minutes).padStart(2, '0');
  const ss = String(seconds).padStart(2, '0');
  if (hours > 0) {
    const hh = String(hours).padStart(2, '0');
    return `${hh}:${mm}:${ss}`;
  }
  return `${mm}:${ss}`;
}

export function getLocalDateKey(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function loadPomodoroConfig(
  store: KeyValueStore = appStorage
): PomodoroConfig {
  try {
    const raw = store.getString(POMODORO_CONFIG_KEY);
    if (!raw) {
      return { ...DEFAULT_POMODORO_CONFIG };
    }
    const parsed: unknown = JSON.parse(raw);
    if (!isObjectRecord(parsed)) {
      return { ...DEFAULT_POMODORO_CONFIG };
    }
    return normalizePomodoroConfig(parsed as Partial<PomodoroConfig>);
  } catch {
    return { ...DEFAULT_POMODORO_CONFIG };
  }
}

export function savePomodoroConfig(
  config: PomodoroConfig,
  store: KeyValueStore = appStorage
): PomodoroConfig {
  const normalized = normalizePomodoroConfig(config);
  try {
    store.set(POMODORO_CONFIG_KEY, JSON.stringify(normalized));
  } catch {
    // Best-effort persistence.
  }
  return normalized;
}

function parseCompletedSession(value: unknown): CompletedPomodoroSession | null {
  if (!isObjectRecord(value)) {
    return null;
  }
  if (
    typeof value.id !== 'string' ||
    typeof value.idempotencyKey !== 'string' ||
    typeof value.startedAt !== 'number' ||
    typeof value.completedAt !== 'number' ||
    typeof value.durationMinutes !== 'number'
  ) {
    return null;
  }
  return {
    id: value.id,
    idempotencyKey: value.idempotencyKey,
    startedAt: value.startedAt,
    completedAt: value.completedAt,
    durationMinutes: Math.max(1, Math.round(value.durationMinutes)),
    subject: normalizeNullableString(value.subject),
    communityId: normalizeNullableString(value.communityId),
    communityName: normalizeNullableString(value.communityName),
    checkinPublished: value.checkinPublished === true,
    checkinQueuedOffline: value.checkinQueuedOffline === true,
  };
}

export function loadPomodoroState(
  config: PomodoroConfig = DEFAULT_POMODORO_CONFIG,
  store: KeyValueStore = appStorage
): PomodoroState {
  try {
    const raw = store.getString(POMODORO_STATE_KEY);
    if (!raw) {
      return createInitialPomodoroState(config);
    }
    const parsed: unknown = JSON.parse(raw);
    if (!isObjectRecord(parsed)) {
      return createInitialPomodoroState(config);
    }
    const phase = isPomodoroPhase(parsed.phase) ? parsed.phase : 'focus';
    const defaultDuration = getPhaseDurationSeconds(phase, config);
    const durationSeconds =
      typeof parsed.durationSeconds === 'number' &&
      Number.isFinite(parsed.durationSeconds) &&
      parsed.durationSeconds > 0
        ? Math.round(parsed.durationSeconds)
        : defaultDuration;
    const status = isPomodoroStatus(parsed.status) ? parsed.status : 'idle';
    const remainingSeconds =
      typeof parsed.remainingSeconds === 'number' &&
      Number.isFinite(parsed.remainingSeconds)
        ? Math.max(0, Math.round(parsed.remainingSeconds))
        : durationSeconds;

    return {
      phase,
      status,
      startedAt:
        typeof parsed.startedAt === 'number' && Number.isFinite(parsed.startedAt)
          ? parsed.startedAt
          : null,
      endAt:
        typeof parsed.endAt === 'number' && Number.isFinite(parsed.endAt)
          ? parsed.endAt
          : null,
      durationSeconds,
      remainingSeconds,
      completedFocusCycles:
        typeof parsed.completedFocusCycles === 'number' &&
        Number.isFinite(parsed.completedFocusCycles)
          ? Math.max(0, Math.floor(parsed.completedFocusCycles))
          : 0,
      subject: typeof parsed.subject === 'string' ? parsed.subject : '',
      communityId: normalizeNullableString(parsed.communityId),
      communityName: normalizeNullableString(parsed.communityName),
      scheduledNotificationId: normalizeNullableString(parsed.scheduledNotificationId),
      nativeActivityId: normalizeNullableString(parsed.nativeActivityId),
      lastCompletedSession: parseCompletedSession(parsed.lastCompletedSession),
      updatedAt:
        typeof parsed.updatedAt === 'number' && Number.isFinite(parsed.updatedAt)
          ? parsed.updatedAt
          : Date.now(),
    };
  } catch {
    return createInitialPomodoroState(config);
  }
}

export function savePomodoroState(
  state: PomodoroState,
  store: KeyValueStore = appStorage
): void {
  try {
    store.set(POMODORO_STATE_KEY, JSON.stringify(state));
  } catch {
    // Best-effort persistence.
  }
}

export function loadPomodoroHistory(
  store: KeyValueStore = appStorage
): PomodoroHistoryEntry[] {
  try {
    const raw = store.getString(POMODORO_HISTORY_KEY);
    if (!raw) {
      return [];
    }
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return [];
    }
    const entries: PomodoroHistoryEntry[] = [];
    for (const item of parsed) {
      if (
        isObjectRecord(item) &&
        typeof item.id === 'string' &&
        typeof item.dateKey === 'string' &&
        typeof item.durationMinutes === 'number' &&
        Number.isFinite(item.durationMinutes) &&
        typeof item.completedAt === 'string'
      ) {
        entries.push({
          id: item.id,
          dateKey: item.dateKey,
          durationMinutes: Math.max(1, Math.round(item.durationMinutes)),
          subject: normalizeNullableString(item.subject),
          communityId: normalizeNullableString(item.communityId),
          completedAt: item.completedAt,
        });
      }
    }
    return entries;
  } catch {
    return [];
  }
}

export function recordCompletedFocusSession(
  session: CompletedPomodoroSession,
  store: KeyValueStore = appStorage
): PomodoroHistoryEntry[] {
  const existing = loadPomodoroHistory(store);
  if (existing.some((entry) => entry.id === session.id)) {
    return existing;
  }
  const completedDate = new Date(session.completedAt);
  const entry: PomodoroHistoryEntry = {
    id: session.id,
    dateKey: getLocalDateKey(completedDate),
    durationMinutes: Math.max(1, Math.round(session.durationMinutes)),
    subject: session.subject,
    communityId: session.communityId,
    completedAt: completedDate.toISOString(),
  };
  const updated = [entry, ...existing].slice(0, MAX_HISTORY_ENTRIES);
  try {
    store.set(POMODORO_HISTORY_KEY, JSON.stringify(updated));
  } catch {
    // Best-effort persistence.
  }
  return updated;
}

export function getTodayFocusedMinutes(
  now: Date = new Date(),
  store: KeyValueStore = appStorage
): number {
  const todayKey = getLocalDateKey(now);
  const entries = loadPomodoroHistory(store);
  return entries.reduce(
    (sum, entry) => (entry.dateKey === todayKey ? sum + entry.durationMinutes : sum),
    0
  );
}

export async function ensurePomodoroNotificationChannel(): Promise<void> {
  if (Platform.OS !== 'android') {
    return;
  }
  try {
    await Notifications.setNotificationChannelAsync(POMODORO_ANDROID_CHANNEL_ID, {
      name: 'Timer Pomodoro',
      importance: Notifications.AndroidImportance.HIGH,
      sound: 'default',
      vibrationPattern: [0, 300, 200, 300],
      enableVibrate: true,
    });
  } catch {
    // Ignore channel setup errors in unsupported environments.
  }
}

export async function schedulePomodoroEndNotification(
  state: PomodoroState,
  now = Date.now()
): Promise<string | null> {
  if (state.status !== 'running' || state.endAt === null || state.endAt <= now) {
    return null;
  }
  try {
    const permissions = await Notifications.getPermissionsAsync();
    let granted = permissions.granted || permissions.status === 'granted';
    if (!granted) {
      const requested = await Notifications.requestPermissionsAsync();
      granted = requested.granted || requested.status === 'granted';
    }
    if (!granted) {
      return null;
    }

    await ensurePomodoroNotificationChannel();

    const isFocus = state.phase === 'focus';
    const subject = normalizeNullableString(state.subject);
    const title = isFocus
      ? 'Sessão de foco concluída!'
      : `${PHASE_LABELS[state.phase]} finalizada`;
    const body = isFocus
      ? subject
        ? `Você concluiu seu foco em ${subject}. Toque para registrar seu check-in.`
        : 'Excelente trabalho! Toque para registrar seu check-in de estudo.'
      : 'Hora de voltar aos estudos com o próximo ciclo de foco.';

    const notificationId = await Notifications.scheduleNotificationAsync({
      content: {
        title,
        body,
        sound: 'default',
        data: {
          type: 'POMODORO_COMPLETE',
          url: 'studywithus://pomodoro',
          phase: state.phase,
        },
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date: new Date(state.endAt),
        channelId: POMODORO_ANDROID_CHANNEL_ID,
      },
    });
    return notificationId;
  } catch {
    return null;
  }
}

export async function cancelPomodoroEndNotification(
  notificationId: string | null | undefined
): Promise<void> {
  if (!notificationId) {
    return;
  }
  try {
    await Notifications.cancelScheduledNotificationAsync(notificationId);
  } catch {
    // Ignore cancellation failures (already fired or unsupported platform).
  }
}

function buildLiveActivityPayload(state: PomodoroState, now = Date.now()): LiveActivityPayload {
  const remaining = computeRemainingSeconds(state, now);
  const endAtMs =
    state.status === 'running' && state.endAt !== null
      ? state.endAt
      : now + remaining * 1000;
  return {
    phase: state.phase,
    startedAtMs: state.startedAt ?? now,
    endAtMs,
    totalSeconds: state.durationSeconds,
    isPaused: state.status === 'paused',
    pausedRemainingSeconds: remaining,
    subject: normalizeNullableString(state.subject),
    communityName: state.communityName,
  };
}

function buildAndroidForegroundPayload(
  state: PomodoroState,
  now = Date.now()
): AndroidForegroundTimerPayload {
  const remaining = computeRemainingSeconds(state, now);
  const subject = normalizeNullableString(state.subject);
  const phaseLabel = PHASE_LABELS[state.phase];
  const title = subject ? `${phaseLabel} · ${subject}` : phaseLabel;
  const body =
    state.status === 'paused'
      ? `Pausado · ${formatCountdown(remaining)} restantes`
      : `Em andamento · ${formatCountdown(remaining)} restantes`;
  const endAtMs =
    state.status === 'running' && state.endAt !== null
      ? state.endAt
      : now + remaining * 1000;
  return {
    title,
    body,
    phase: state.phase,
    endAtMs,
    remainingSeconds: remaining,
    isPaused: state.status === 'paused',
    deepLinkUrl: 'studywithus://pomodoro',
  };
}

export async function syncPomodoroNativeActivity(
  state: PomodoroState
): Promise<string | null> {
  const active = state.status === 'running' || state.status === 'paused';

  if (Platform.OS === 'ios') {
    if (!active) {
      if (state.nativeActivityId) {
        await stopPomodoroLiveActivity(state.nativeActivityId);
      }
      return null;
    }
    const payload = buildLiveActivityPayload(state);
    if (state.nativeActivityId) {
      const updated = await updatePomodoroLiveActivity(state.nativeActivityId, payload);
      if (updated) {
        return state.nativeActivityId;
      }
    }
    const started = await startPomodoroLiveActivity(payload);
    return started.activityId;
  }

  if (Platform.OS === 'android') {
    if (!active) {
      await stopAndroidForegroundTimer();
      return null;
    }
    const payload = buildAndroidForegroundPayload(state);
    if (state.nativeActivityId === 'android-foreground-timer') {
      const updated = await updateAndroidForegroundTimer(payload);
      if (updated) {
        return 'android-foreground-timer';
      }
    }
    const started = await startAndroidForegroundTimer(payload);
    return started ? 'android-foreground-timer' : null;
  }

  return null;
}

export function buildPomodoroCheckinPayload(
  session: CompletedPomodoroSession
): CreateCheckinData {
  const subject = normalizeNullableString(session.subject);
  const caption = subject
    ? `Concluí ${session.durationMinutes} min de foco em ${subject} com o Pomodoro do StudyWithUs.`
    : `Concluí ${session.durationMinutes} min de foco com o Pomodoro do StudyWithUs.`;

  return {
    caption,
    subject,
    durationMinutes: session.durationMinutes,
    communityId: session.communityId,
    countsAsCheckin: true,
    tags: ['pomodoro'],
  };
}

function isTransientStatus(status: number | undefined): boolean {
  if (status === undefined || status === 0) {
    return true;
  }
  return status === 408 || status === 429 || status >= 500;
}

export async function submitPomodoroCheckin(
  session: CompletedPomodoroSession,
  deps: SubmitPomodoroCheckinDeps
): Promise<SubmitPomodoroCheckinResult> {
  if (session.checkinPublished || session.checkinQueuedOffline) {
    return { status: 'already_submitted' };
  }

  const payload = buildPomodoroCheckinPayload(session);
  const createCheckinFn = deps.createCheckinFn ?? createCheckin;

  if (!deps.isOnline) {
    if (!deps.enqueueCheckinFn) {
      return {
        status: 'error',
        error: 'Sem conexão e fila offline indisponível no momento.',
      };
    }
    deps.enqueueCheckinFn({
      payload,
      author: deps.author,
      communityName: session.communityName,
      idempotencyKey: session.idempotencyKey,
    });
    return { status: 'queued' };
  }

  try {
    const checkin = await createCheckinFn(payload, session.idempotencyKey);
    return { status: 'published', checkin };
  } catch (error) {
    const extracted = extractApiError(
      error,
      'Não foi possível registrar seu check-in agora.'
    );
    if (isTransientStatus(extracted.status) && deps.enqueueCheckinFn) {
      deps.enqueueCheckinFn({
        payload,
        author: deps.author,
        communityName: session.communityName,
        idempotencyKey: session.idempotencyKey,
      });
      return { status: 'queued' };
    }
    return {
      status: 'error',
      error: extracted.message,
    };
  }
}

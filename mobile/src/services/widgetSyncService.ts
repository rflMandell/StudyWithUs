import {
  reloadNativeWidgets,
  syncNativeWidgetSnapshot,
} from '@/services/nativeBridge';
import { appStorage, type KeyValueStore } from '@/storage/localStorage';

export const WIDGET_SNAPSHOT_STORAGE_KEY = 'swu.widget.snapshot.v1';
export const WIDGET_DAILY_GOAL_MINUTES_KEY = 'swu.widget.daily_goal_minutes.v1';
export const DEFAULT_DAILY_GOAL_MINUTES = 30;

const MIN_DAILY_GOAL_MINUTES = 10;
const MAX_DAILY_GOAL_MINUTES = 360;

export const WIDGET_DEEP_LINKS = {
  pomodoro: 'studywithus://pomodoro',
  checkin: 'studywithus://checkin',
  home: 'studywithus://',
} as const;

export interface WidgetPomodoroSummary {
  phase: 'focus' | 'shortBreak' | 'longBreak';
  status: 'idle' | 'running' | 'paused' | 'completed';
  endAt: string | null;
  remainingSeconds: number;
  subject: string | null;
}

export interface WidgetSnapshot {
  version: 1;
  updatedAt: string;
  userName: string;
  currentStreak: number;
  longestStreak: number;
  dailyGoalCompleted: boolean;
  todayStudyMinutes: number;
  dailyGoalMinutes: number;
  activePomodoro: WidgetPomodoroSummary | null;
  deepLinks: {
    pomodoro: 'studywithus://pomodoro';
    checkin: 'studywithus://checkin';
    home: 'studywithus://';
  };
}

export interface BuildWidgetSnapshotInput {
  userName: string;
  currentStreak: number;
  longestStreak?: number;
  todayStudyMinutes: number;
  dailyGoalMinutes?: number;
  completedToday?: boolean;
  activePomodoro?: WidgetPomodoroSummary | null;
  now?: Date;
}

export interface SyncWidgetSnapshotResult {
  snapshot: WidgetSnapshot;
  syncedNative: boolean;
  skippedUnchanged: boolean;
}

function clampDailyGoalMinutes(minutes: number): number {
  if (!Number.isFinite(minutes)) {
    return DEFAULT_DAILY_GOAL_MINUTES;
  }
  return Math.min(
    MAX_DAILY_GOAL_MINUTES,
    Math.max(MIN_DAILY_GOAL_MINUTES, Math.round(minutes)),
  );
}

function sanitizeNonNegativeInt(value: number | undefined): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return 0;
  }
  return Math.max(0, Math.floor(value));
}

function sanitizeActivePomodoro(
  summary: WidgetPomodoroSummary | null | undefined,
): WidgetPomodoroSummary | null {
  if (!summary) {
    return null;
  }
  const trimmedSubject = summary.subject?.trim() ?? '';
  return {
    phase: summary.phase,
    status: summary.status,
    endAt:
      typeof summary.endAt === 'string' && summary.endAt.length > 0
        ? summary.endAt
        : null,
    remainingSeconds: sanitizeNonNegativeInt(summary.remainingSeconds),
    subject: trimmedSubject.length > 0 ? trimmedSubject : null,
  };
}

export function getDailyGoalMinutes(store: KeyValueStore = appStorage): number {
  try {
    const raw = store.getString(WIDGET_DAILY_GOAL_MINUTES_KEY);
    if (!raw) {
      return DEFAULT_DAILY_GOAL_MINUTES;
    }
    const parsed = Number(raw);
    if (!Number.isFinite(parsed)) {
      return DEFAULT_DAILY_GOAL_MINUTES;
    }
    return clampDailyGoalMinutes(parsed);
  } catch {
    return DEFAULT_DAILY_GOAL_MINUTES;
  }
}

export function setDailyGoalMinutes(
  minutes: number,
  store: KeyValueStore = appStorage,
): number {
  const clamped = clampDailyGoalMinutes(minutes);
  store.set(WIDGET_DAILY_GOAL_MINUTES_KEY, String(clamped));
  return clamped;
}

export function buildWidgetSnapshot(
  input: BuildWidgetSnapshotInput,
): WidgetSnapshot {
  const safeCurrentStreak = sanitizeNonNegativeInt(input.currentStreak);
  const safeLongestStreak = Math.max(
    safeCurrentStreak,
    sanitizeNonNegativeInt(input.longestStreak),
  );
  const safeTodayMinutes = sanitizeNonNegativeInt(input.todayStudyMinutes);
  const safeGoalMinutes = clampDailyGoalMinutes(
    input.dailyGoalMinutes ?? DEFAULT_DAILY_GOAL_MINUTES,
  );
  const dailyGoalCompleted =
    Boolean(input.completedToday) || safeTodayMinutes >= safeGoalMinutes;
  const now = input.now ?? new Date();

  return {
    version: 1,
    updatedAt: now.toISOString(),
    userName: input.userName.trim(),
    currentStreak: safeCurrentStreak,
    longestStreak: safeLongestStreak,
    dailyGoalCompleted,
    todayStudyMinutes: safeTodayMinutes,
    dailyGoalMinutes: safeGoalMinutes,
    activePomodoro: sanitizeActivePomodoro(input.activePomodoro),
    deepLinks: { ...WIDGET_DEEP_LINKS },
  };
}

export function loadWidgetSnapshot(
  store: KeyValueStore = appStorage,
): WidgetSnapshot | null {
  try {
    const raw = store.getString(WIDGET_SNAPSHOT_STORAGE_KEY);
    if (!raw) {
      return null;
    }
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null) {
      return null;
    }
    const candidate = parsed as Partial<WidgetSnapshot>;
    if (
      candidate.version !== 1 ||
      typeof candidate.updatedAt !== 'string' ||
      typeof candidate.userName !== 'string' ||
      typeof candidate.currentStreak !== 'number' ||
      typeof candidate.longestStreak !== 'number' ||
      typeof candidate.dailyGoalCompleted !== 'boolean' ||
      typeof candidate.todayStudyMinutes !== 'number' ||
      typeof candidate.dailyGoalMinutes !== 'number' ||
      typeof candidate.deepLinks !== 'object' ||
      candidate.deepLinks === null
    ) {
      return null;
    }
    return candidate as WidgetSnapshot;
  } catch {
    return null;
  }
}

function arePomodoroSummariesEqual(
  a: WidgetPomodoroSummary | null,
  b: WidgetPomodoroSummary | null,
): boolean {
  if (a === b) {
    return true;
  }
  if (!a || !b) {
    return false;
  }
  return (
    a.phase === b.phase &&
    a.status === b.status &&
    a.endAt === b.endAt &&
    a.remainingSeconds === b.remainingSeconds &&
    a.subject === b.subject
  );
}

export function hasSnapshotMeaningfullyChanged(
  prev: WidgetSnapshot | null,
  next: WidgetSnapshot,
): boolean {
  if (!prev) {
    return true;
  }
  return (
    prev.version !== next.version ||
    prev.userName !== next.userName ||
    prev.currentStreak !== next.currentStreak ||
    prev.longestStreak !== next.longestStreak ||
    prev.dailyGoalCompleted !== next.dailyGoalCompleted ||
    prev.todayStudyMinutes !== next.todayStudyMinutes ||
    prev.dailyGoalMinutes !== next.dailyGoalMinutes ||
    prev.deepLinks.pomodoro !== next.deepLinks.pomodoro ||
    prev.deepLinks.checkin !== next.deepLinks.checkin ||
    prev.deepLinks.home !== next.deepLinks.home ||
    !arePomodoroSummariesEqual(prev.activePomodoro, next.activePomodoro)
  );
}

export async function syncWidgetSnapshot(
  input: BuildWidgetSnapshotInput,
  options?: { force?: boolean; store?: KeyValueStore },
): Promise<SyncWidgetSnapshotResult> {
  const store = options?.store ?? appStorage;
  const force = options?.force ?? false;
  const prev = loadWidgetSnapshot(store);
  const dailyGoalMinutes = input.dailyGoalMinutes ?? getDailyGoalMinutes(store);
  const next = buildWidgetSnapshot({
    ...input,
    dailyGoalMinutes,
  });

  if (!force && !hasSnapshotMeaningfullyChanged(prev, next)) {
    return {
      snapshot: prev ?? next,
      syncedNative: false,
      skippedUnchanged: true,
    };
  }

  const serialized = JSON.stringify(next);
  store.set(WIDGET_SNAPSHOT_STORAGE_KEY, serialized);

  let syncedNative = false;
  try {
    syncedNative = await syncNativeWidgetSnapshot(serialized);
    if (syncedNative) {
      await reloadNativeWidgets();
    }
  } catch {
    syncedNative = false;
  }

  return {
    snapshot: next,
    syncedNative,
    skippedUnchanged: false,
  };
}

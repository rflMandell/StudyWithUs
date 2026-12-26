import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';

import { appStorage, type KeyValueStore } from '@/storage/localStorage';

export const REMINDERS_CONFIG_KEY = 'swu.local_reminders.config.v1';
export const REMINDERS_ANDROID_CHANNEL_ID = 'studywithus_reminders';

const MINUTES_PER_DAY = 24 * 60;

export interface StudyRemindersConfig {
  dailyReminderEnabled: boolean;
  dailyReminderHour: number;
  dailyReminderMinute: number;
  streakProtectionEnabled: boolean;
  streakProtectionHour: number;
  streakProtectionMinute: number;
  lastCompletedDateKey: string | null;
  dailyNotificationId: string | null;
  streakNotificationId: string | null;
  updatedAt: string;
}

export type StudyRemindersConfigPatch = Partial<
  Pick<
    StudyRemindersConfig,
    | 'dailyReminderEnabled'
    | 'dailyReminderHour'
    | 'dailyReminderMinute'
    | 'streakProtectionEnabled'
    | 'streakProtectionHour'
    | 'streakProtectionMinute'
    | 'lastCompletedDateKey'
  >
>;

export interface ReconcileRemindersInput {
  currentStreak?: number;
  completedToday?: boolean;
  now?: Date;
  store?: KeyValueStore;
  requestPermission?: boolean;
}

export interface ReconcileRemindersResult {
  config: StudyRemindersConfig;
  permissionGranted: boolean;
  dailyScheduled: boolean;
  streakAlertScheduledFor: Date | null;
  skippedTodayBecauseCompleted: boolean;
}

function createDefaultConfig(): StudyRemindersConfig {
  return {
    dailyReminderEnabled: false,
    dailyReminderHour: 19,
    dailyReminderMinute: 0,
    streakProtectionEnabled: true,
    streakProtectionHour: 21,
    streakProtectionMinute: 30,
    lastCompletedDateKey: null,
    dailyNotificationId: null,
    streakNotificationId: null,
    updatedAt: new Date(0).toISOString(),
  };
}

export function getLocalDateKey(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function normalizeTime(
  hour: number,
  minute: number,
): { hour: number; minute: number } {
  const safeHour = Number.isFinite(hour) ? Math.trunc(hour) : 0;
  const safeMinute = Number.isFinite(minute) ? Math.trunc(minute) : 0;
  const rawTotal = safeHour * 60 + safeMinute;
  const wrappedTotal = ((rawTotal % MINUTES_PER_DAY) + MINUTES_PER_DAY) % MINUTES_PER_DAY;
  return {
    hour: Math.floor(wrappedTotal / 60),
    minute: wrappedTotal % 60,
  };
}

export function formatTimeHHMM(hour: number, minute: number): string {
  const normalized = normalizeTime(hour, minute);
  return `${String(normalized.hour).padStart(2, '0')}:${String(normalized.minute).padStart(2, '0')}`;
}

export function hasCompletedGoalToday(
  lastCompletedDateKey: string | null,
  now: Date = new Date(),
): boolean {
  if (!lastCompletedDateKey) {
    return false;
  }
  return lastCompletedDateKey === getLocalDateKey(now);
}

export function computeNextStreakAlertDate(
  hour: number,
  minute: number,
  completedToday: boolean,
  now: Date = new Date(),
): Date {
  const normalized = normalizeTime(hour, minute);
  const candidate = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate(),
    normalized.hour,
    normalized.minute,
    0,
    0,
  );

  if (!completedToday && candidate.getTime() > now.getTime()) {
    return candidate;
  }

  return new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate() + 1,
    normalized.hour,
    normalized.minute,
    0,
    0,
  );
}

export async function ensureRemindersAndroidChannel(): Promise<void> {
  if (Platform.OS !== 'android') {
    return;
  }
  try {
    await Notifications.setNotificationChannelAsync(REMINDERS_ANDROID_CHANNEL_ID, {
      name: 'Lembretes de estudo',
      importance: Notifications.AndroidImportance.HIGH,
      sound: 'default',
      vibrationPattern: [0, 250, 250, 250],
    });
  } catch {
    // Ignore channel setup failures in environments without native support.
  }
}

function sanitizeConfig(input: Partial<StudyRemindersConfig>): StudyRemindersConfig {
  const defaults = createDefaultConfig();
  const dailyTime = normalizeTime(
    typeof input.dailyReminderHour === 'number'
      ? input.dailyReminderHour
      : defaults.dailyReminderHour,
    typeof input.dailyReminderMinute === 'number'
      ? input.dailyReminderMinute
      : defaults.dailyReminderMinute,
  );
  const streakTime = normalizeTime(
    typeof input.streakProtectionHour === 'number'
      ? input.streakProtectionHour
      : defaults.streakProtectionHour,
    typeof input.streakProtectionMinute === 'number'
      ? input.streakProtectionMinute
      : defaults.streakProtectionMinute,
  );

  return {
    dailyReminderEnabled:
      typeof input.dailyReminderEnabled === 'boolean'
        ? input.dailyReminderEnabled
        : defaults.dailyReminderEnabled,
    dailyReminderHour: dailyTime.hour,
    dailyReminderMinute: dailyTime.minute,
    streakProtectionEnabled:
      typeof input.streakProtectionEnabled === 'boolean'
        ? input.streakProtectionEnabled
        : defaults.streakProtectionEnabled,
    streakProtectionHour: streakTime.hour,
    streakProtectionMinute: streakTime.minute,
    lastCompletedDateKey:
      typeof input.lastCompletedDateKey === 'string' && input.lastCompletedDateKey.length > 0
        ? input.lastCompletedDateKey
        : null,
    dailyNotificationId:
      typeof input.dailyNotificationId === 'string' && input.dailyNotificationId.length > 0
        ? input.dailyNotificationId
        : null,
    streakNotificationId:
      typeof input.streakNotificationId === 'string' && input.streakNotificationId.length > 0
        ? input.streakNotificationId
        : null,
    updatedAt:
      typeof input.updatedAt === 'string' && input.updatedAt.length > 0
        ? input.updatedAt
        : defaults.updatedAt,
  };
}

export function loadStudyRemindersConfig(
  store: KeyValueStore = appStorage,
): StudyRemindersConfig {
  try {
    const raw = store.getString(REMINDERS_CONFIG_KEY);
    if (!raw) {
      return createDefaultConfig();
    }
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null) {
      return createDefaultConfig();
    }
    return sanitizeConfig(parsed as Partial<StudyRemindersConfig>);
  } catch {
    return createDefaultConfig();
  }
}

export function saveStudyRemindersConfig(
  config: StudyRemindersConfig,
  store: KeyValueStore = appStorage,
): StudyRemindersConfig {
  const sanitized = sanitizeConfig(config);
  store.set(REMINDERS_CONFIG_KEY, JSON.stringify(sanitized));
  return sanitized;
}

async function safeCancelScheduledNotification(id: string | null): Promise<void> {
  if (!id) {
    return;
  }
  try {
    await Notifications.cancelScheduledNotificationAsync(id);
  } catch {
    // Ignore failures when the notification has already fired or platform lacks support.
  }
}

async function ensureNotificationPermission(requestPermission: boolean): Promise<boolean> {
  try {
    const current = await Notifications.getPermissionsAsync();
    if (current.granted || current.status === 'granted') {
      return true;
    }
    if (!requestPermission) {
      return false;
    }
    const requested = await Notifications.requestPermissionsAsync();
    return requested.granted || requested.status === 'granted';
  } catch {
    return false;
  }
}

export async function reconcileSmartReminders(
  input?: ReconcileRemindersInput,
): Promise<ReconcileRemindersResult> {
  const store = input?.store ?? appStorage;
  const now = input?.now ?? new Date();
  const requestPermission = input?.requestPermission ?? true;
  const currentStreak =
    typeof input?.currentStreak === 'number' && Number.isFinite(input.currentStreak)
      ? Math.max(0, Math.floor(input.currentStreak))
      : 0;

  const currentConfig = loadStudyRemindersConfig(store);

  await safeCancelScheduledNotification(currentConfig.dailyNotificationId);
  await safeCancelScheduledNotification(currentConfig.streakNotificationId);

  const completedToday =
    input?.completedToday ?? hasCompletedGoalToday(currentConfig.lastCompletedDateKey, now);

  if (!currentConfig.dailyReminderEnabled && !currentConfig.streakProtectionEnabled) {
    const saved = saveStudyRemindersConfig(
      {
        ...currentConfig,
        dailyNotificationId: null,
        streakNotificationId: null,
        updatedAt: now.toISOString(),
      },
      store,
    );
    return {
      config: saved,
      permissionGranted: false,
      dailyScheduled: false,
      streakAlertScheduledFor: null,
      skippedTodayBecauseCompleted: false,
    };
  }

  const permissionGranted = await ensureNotificationPermission(requestPermission);
  if (!permissionGranted) {
    const saved = saveStudyRemindersConfig(
      {
        ...currentConfig,
        dailyNotificationId: null,
        streakNotificationId: null,
        updatedAt: now.toISOString(),
      },
      store,
    );
    return {
      config: saved,
      permissionGranted: false,
      dailyScheduled: false,
      streakAlertScheduledFor: null,
      skippedTodayBecauseCompleted: false,
    };
  }

  await ensureRemindersAndroidChannel();

  let dailyNotificationId: string | null = null;
  let dailyScheduled = false;
  if (currentConfig.dailyReminderEnabled) {
    const dailyTime = normalizeTime(
      currentConfig.dailyReminderHour,
      currentConfig.dailyReminderMinute,
    );
    try {
      dailyNotificationId = await Notifications.scheduleNotificationAsync({
        content: {
          title: 'Hora de estudar!',
          body: 'Reserve alguns minutos agora para avançar nos seus estudos.',
          sound: 'default',
          data: {
            type: 'STUDY_REMINDER',
            url: 'studywithus://pomodoro',
          },
        },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.DAILY,
          hour: dailyTime.hour,
          minute: dailyTime.minute,
          channelId: REMINDERS_ANDROID_CHANNEL_ID,
        },
      });
      dailyScheduled = true;
    } catch {
      dailyNotificationId = null;
      dailyScheduled = false;
    }
  }

  let streakNotificationId: string | null = null;
  let streakAlertScheduledFor: Date | null = null;
  let skippedTodayBecauseCompleted = false;
  if (currentConfig.streakProtectionEnabled) {
    const streakTime = normalizeTime(
      currentConfig.streakProtectionHour,
      currentConfig.streakProtectionMinute,
    );
    const nextAlertDate = computeNextStreakAlertDate(
      streakTime.hour,
      streakTime.minute,
      completedToday,
      now,
    );
    skippedTodayBecauseCompleted = completedToday;

    const body =
      currentStreak > 0
        ? `Sua sequência de ${currentStreak} dias está em risco! Faça um check-in rápido antes do fim do dia.`
        : 'Não perca o ritmo! Faça seu check-in de estudo hoje.';

    try {
      streakNotificationId = await Notifications.scheduleNotificationAsync({
        content: {
          title: 'Proteja sua sequência',
          body,
          sound: 'default',
          data: {
            type: 'STREAK_PROTECTION',
            url: 'studywithus://checkin',
          },
        },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.DATE,
          date: nextAlertDate,
          channelId: REMINDERS_ANDROID_CHANNEL_ID,
        },
      });
      streakAlertScheduledFor = nextAlertDate;
    } catch {
      streakNotificationId = null;
      streakAlertScheduledFor = null;
    }
  }

  const saved = saveStudyRemindersConfig(
    {
      ...currentConfig,
      dailyNotificationId,
      streakNotificationId,
      updatedAt: now.toISOString(),
    },
    store,
  );

  return {
    config: saved,
    permissionGranted: true,
    dailyScheduled,
    streakAlertScheduledFor,
    skippedTodayBecauseCompleted,
  };
}

export async function updateStudyRemindersConfig(
  patch: StudyRemindersConfigPatch,
  options?: Omit<ReconcileRemindersInput, 'requestPermission'> & {
    requestPermission?: boolean;
  },
): Promise<ReconcileRemindersResult> {
  const store = options?.store ?? appStorage;
  const now = options?.now ?? new Date();
  const current = loadStudyRemindersConfig(store);

  const dailyTime = normalizeTime(
    patch.dailyReminderHour ?? current.dailyReminderHour,
    patch.dailyReminderMinute ?? current.dailyReminderMinute,
  );
  const streakTime = normalizeTime(
    patch.streakProtectionHour ?? current.streakProtectionHour,
    patch.streakProtectionMinute ?? current.streakProtectionMinute,
  );

  saveStudyRemindersConfig(
    {
      ...current,
      ...(patch.dailyReminderEnabled !== undefined
        ? { dailyReminderEnabled: patch.dailyReminderEnabled }
        : {}),
      dailyReminderHour: dailyTime.hour,
      dailyReminderMinute: dailyTime.minute,
      ...(patch.streakProtectionEnabled !== undefined
        ? { streakProtectionEnabled: patch.streakProtectionEnabled }
        : {}),
      streakProtectionHour: streakTime.hour,
      streakProtectionMinute: streakTime.minute,
      ...(patch.lastCompletedDateKey !== undefined
        ? { lastCompletedDateKey: patch.lastCompletedDateKey }
        : {}),
      updatedAt: now.toISOString(),
    },
    store,
  );

  return reconcileSmartReminders({
    currentStreak: options?.currentStreak,
    completedToday: options?.completedToday,
    now,
    store,
    requestPermission: options?.requestPermission,
  });
}

export async function markDailyGoalCompleted(options?: {
  currentStreak?: number;
  now?: Date;
  store?: KeyValueStore;
  requestPermission?: boolean;
}): Promise<ReconcileRemindersResult> {
  const store = options?.store ?? appStorage;
  const now = options?.now ?? new Date();
  const current = loadStudyRemindersConfig(store);

  saveStudyRemindersConfig(
    {
      ...current,
      lastCompletedDateKey: getLocalDateKey(now),
      updatedAt: now.toISOString(),
    },
    store,
  );

  return reconcileSmartReminders({
    currentStreak: options?.currentStreak,
    completedToday: true,
    now,
    store,
    requestPermission: options?.requestPermission ?? false,
  });
}

export async function cancelAllStudyReminders(
  store: KeyValueStore = appStorage,
): Promise<StudyRemindersConfig> {
  const current = loadStudyRemindersConfig(store);
  await safeCancelScheduledNotification(current.dailyNotificationId);
  await safeCancelScheduledNotification(current.streakNotificationId);

  return saveStudyRemindersConfig(
    {
      ...current,
      dailyReminderEnabled: false,
      streakProtectionEnabled: false,
      dailyNotificationId: null,
      streakNotificationId: null,
      updatedAt: new Date().toISOString(),
    },
    store,
  );
}

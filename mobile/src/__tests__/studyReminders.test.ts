import React from 'react';
import { fireEvent, render, waitFor } from '@testing-library/react-native';
import * as Notifications from 'expo-notifications';

import { LocalRemindersCard } from '@/components/settings/LocalRemindersCard';
import {
  REMINDERS_ANDROID_CHANNEL_ID,
  cancelAllStudyReminders,
  computeNextStreakAlertDate,
  formatTimeHHMM,
  getLocalDateKey,
  hasCompletedGoalToday,
  loadStudyRemindersConfig,
  markDailyGoalCompleted,
  normalizeTime,
  reconcileSmartReminders,
  saveStudyRemindersConfig,
  updateStudyRemindersConfig,
} from '@/services/studyReminderService';
import { appStorage, createMemoryKeyValueStore } from '@/storage/localStorage';
import { ThemeProvider } from '@/theme';

const mockedGetPermissions = jest.mocked(Notifications.getPermissionsAsync);
const mockedRequestPermissions = jest.mocked(Notifications.requestPermissionsAsync);
const mockedSchedule = jest.mocked(Notifications.scheduleNotificationAsync);
const mockedCancel = jest.mocked(Notifications.cancelScheduledNotificationAsync);

function renderRemindersCard(currentStreak = 7) {
  return render(
    React.createElement(
      ThemeProvider,
      null,
      React.createElement(LocalRemindersCard, { currentStreak }),
    ),
  );
}

describe('studyReminderService', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    appStorage.clearAll();
    mockedGetPermissions.mockResolvedValue({
      status: 'granted',
      granted: true,
    } as Awaited<ReturnType<typeof Notifications.getPermissionsAsync>>);
    mockedRequestPermissions.mockResolvedValue({
      status: 'granted',
      granted: true,
    } as Awaited<ReturnType<typeof Notifications.requestPermissionsAsync>>);
  });

  describe('pure helpers', () => {
    it('normalizes and formats time values including wrap-around', () => {
      expect(normalizeTime(19, 0)).toEqual({ hour: 19, minute: 0 });
      expect(normalizeTime(23, 75)).toEqual({ hour: 0, minute: 15 });
      expect(normalizeTime(0, -15)).toEqual({ hour: 23, minute: 45 });
      expect(formatTimeHHMM(8, 5)).toBe('08:05');
      expect(formatTimeHHMM(24, 30)).toBe('00:30');
    });

    it('detects whether the goal was completed today', () => {
      const now = new Date(2026, 11, 26, 15, 0, 0);
      expect(hasCompletedGoalToday(null, now)).toBe(false);
      expect(hasCompletedGoalToday(getLocalDateKey(now), now)).toBe(true);
      expect(hasCompletedGoalToday('2026-12-25', now)).toBe(false);
    });

    it('computes next streak alert date correctly for future/past/completed states', () => {
      const now = new Date(2026, 11, 26, 18, 0, 0);

      // Not completed & future today -> today
      const todayFuture = computeNextStreakAlertDate(21, 30, false, now);
      expect(todayFuture).toEqual(new Date(2026, 11, 26, 21, 30, 0, 0));

      // Completed today -> tomorrow
      const completedToday = computeNextStreakAlertDate(21, 30, true, now);
      expect(completedToday).toEqual(new Date(2026, 11, 27, 21, 30, 0, 0));

      // Not completed & past today -> tomorrow
      const pastToday = computeNextStreakAlertDate(17, 0, false, now);
      expect(pastToday).toEqual(new Date(2026, 11, 27, 17, 0, 0, 0));
    });
  });

  describe('reconcileSmartReminders & lifecycle', () => {
    it('schedules daily reminder with DAILY trigger and studywithus://pomodoro URL', async () => {
      const store = createMemoryKeyValueStore();
      const now = new Date(2026, 11, 26, 14, 0, 0);

      saveStudyRemindersConfig(
        {
          dailyReminderEnabled: true,
          dailyReminderHour: 19,
          dailyReminderMinute: 0,
          streakProtectionEnabled: false,
          streakProtectionHour: 21,
          streakProtectionMinute: 30,
          lastCompletedDateKey: null,
          dailyNotificationId: null,
          streakNotificationId: null,
          updatedAt: now.toISOString(),
        },
        store,
      );

      const result = await reconcileSmartReminders({
        currentStreak: 5,
        now,
        store,
      });

      expect(result.permissionGranted).toBe(true);
      expect(result.dailyScheduled).toBe(true);
      expect(result.config.dailyNotificationId).toBeTruthy();

      expect(mockedSchedule).toHaveBeenCalledWith(
        expect.objectContaining({
          content: expect.objectContaining({
            data: expect.objectContaining({
              type: 'STUDY_REMINDER',
              url: 'studywithus://pomodoro',
            }),
          }),
          trigger: expect.objectContaining({
            type: Notifications.SchedulableTriggerInputTypes.DAILY,
            hour: 19,
            minute: 0,
            channelId: REMINDERS_ANDROID_CHANNEL_ID,
          }),
        }),
      );
    });

    it('cancels previous notification ID before rescheduling on hour/minute change', async () => {
      const store = createMemoryKeyValueStore();
      const now = new Date(2026, 11, 26, 10, 0, 0);

      const first = await updateStudyRemindersConfig(
        {
          dailyReminderEnabled: true,
          dailyReminderHour: 14,
          dailyReminderMinute: 0,
          streakProtectionEnabled: false,
        },
        { now, store },
      );
      const firstId = first.config.dailyNotificationId;
      expect(firstId).toBeTruthy();

      mockedCancel.mockClear();
      const second = await updateStudyRemindersConfig(
        {
          dailyReminderHour: 20,
          dailyReminderMinute: 15,
        },
        { now, store },
      );

      expect(mockedCancel).toHaveBeenCalledWith(firstId);
      expect(second.config.dailyNotificationId).toBeTruthy();
      expect(second.config.dailyNotificationId).not.toBe(firstId);
      const remaining = await Notifications.getAllScheduledNotificationsAsync();
      expect(remaining).toHaveLength(1);
    });

    it('schedules streak protection alert for today when not completed and includes currentStreak in body', async () => {
      const store = createMemoryKeyValueStore();
      const now = new Date(2026, 11, 26, 16, 0, 0);

      saveStudyRemindersConfig(
        {
          dailyReminderEnabled: false,
          dailyReminderHour: 19,
          dailyReminderMinute: 0,
          streakProtectionEnabled: true,
          streakProtectionHour: 21,
          streakProtectionMinute: 30,
          lastCompletedDateKey: null,
          dailyNotificationId: null,
          streakNotificationId: null,
          updatedAt: now.toISOString(),
        },
        store,
      );

      const result = await reconcileSmartReminders({
        currentStreak: 12,
        now,
        store,
      });

      expect(result.skippedTodayBecauseCompleted).toBe(false);
      expect(result.streakAlertScheduledFor).toEqual(new Date(2026, 11, 26, 21, 30, 0, 0));

      expect(mockedSchedule).toHaveBeenCalledWith(
        expect.objectContaining({
          content: expect.objectContaining({
            body: expect.stringContaining('12 dias'),
            data: expect.objectContaining({
              type: 'STREAK_PROTECTION',
              url: 'studywithus://checkin',
            }),
          }),
          trigger: expect.objectContaining({
            type: Notifications.SchedulableTriggerInputTypes.DATE,
            date: new Date(2026, 11, 26, 21, 30, 0, 0),
          }),
        }),
      );
    });

    it('markDailyGoalCompleted persists dateKey, cancels today alert, schedules tomorrow alert with requestPermission: false by default', async () => {
      const store = createMemoryKeyValueStore();
      const now = new Date(2026, 11, 26, 16, 0, 0);

      const initial = await reconcileSmartReminders({
        currentStreak: 8,
        now,
        store,
      });
      const todayAlertId = initial.config.streakNotificationId;
      expect(todayAlertId).toBeTruthy();

      mockedCancel.mockClear();
      mockedRequestPermissions.mockClear();

      const completed = await markDailyGoalCompleted({
        currentStreak: 8,
        now,
        store,
      });

      expect(mockedRequestPermissions).not.toHaveBeenCalled();
      expect(mockedCancel).toHaveBeenCalledWith(todayAlertId);
      expect(completed.config.lastCompletedDateKey).toBe(getLocalDateKey(now));
      expect(completed.skippedTodayBecauseCompleted).toBe(true);
      expect(completed.streakAlertScheduledFor).toEqual(
        new Date(2026, 11, 27, 21, 30, 0, 0),
      );
    });

    it('returns permissionGranted: false and leaves notification IDs null when permission is denied', async () => {
      const store = createMemoryKeyValueStore();
      mockedGetPermissions.mockResolvedValueOnce({
        status: 'denied',
        granted: false,
      } as Awaited<ReturnType<typeof Notifications.getPermissionsAsync>>);
      mockedRequestPermissions.mockResolvedValueOnce({
        status: 'denied',
        granted: false,
      } as Awaited<ReturnType<typeof Notifications.requestPermissionsAsync>>);

      const result = await updateStudyRemindersConfig(
        {
          dailyReminderEnabled: true,
          streakProtectionEnabled: true,
        },
        { store, requestPermission: true },
      );

      expect(result.permissionGranted).toBe(false);
      expect(result.dailyScheduled).toBe(false);
      expect(result.streakAlertScheduledFor).toBeNull();
      expect(result.config.dailyNotificationId).toBeNull();
      expect(result.config.streakNotificationId).toBeNull();
    });

    it('cancelAllStudyReminders clears scheduled IDs and disables reminders', async () => {
      const store = createMemoryKeyValueStore();
      const active = await updateStudyRemindersConfig(
        {
          dailyReminderEnabled: true,
          streakProtectionEnabled: true,
        },
        { store },
      );
      expect(active.config.dailyNotificationId).toBeTruthy();
      expect(active.config.streakNotificationId).toBeTruthy();

      mockedCancel.mockClear();
      const cleared = await cancelAllStudyReminders(store);

      expect(mockedCancel).toHaveBeenCalledWith(active.config.dailyNotificationId);
      expect(mockedCancel).toHaveBeenCalledWith(active.config.streakNotificationId);
      expect(cleared.dailyReminderEnabled).toBe(false);
      expect(cleared.streakProtectionEnabled).toBe(false);
      expect(cleared.dailyNotificationId).toBeNull();
      expect(cleared.streakNotificationId).toBeNull();
      expect(loadStudyRemindersConfig(store).dailyNotificationId).toBeNull();
    });
  });
});

describe('LocalRemindersCard', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    appStorage.clearAll();
    mockedGetPermissions.mockResolvedValue({
      status: 'granted',
      granted: true,
    } as Awaited<ReturnType<typeof Notifications.getPermissionsAsync>>);
    mockedRequestPermissions.mockResolvedValue({
      status: 'granted',
      granted: true,
    } as Awaited<ReturnType<typeof Notifications.requestPermissionsAsync>>);
  });

  it('toggles daily reminder and streak protection switches', async () => {
    const { getByTestId, findByText } = renderRemindersCard(7);

    const dailyToggle = getByTestId('local-reminder-daily-toggle');
    expect(dailyToggle.props.value).toBe(false);

    fireEvent(dailyToggle, 'valueChange', true);
    await waitFor(() => {
      expect(getByTestId('local-reminder-daily-toggle').props.value).toBe(true);
    });

    const streakToggle = getByTestId('local-reminder-streak-toggle');
    expect(streakToggle.props.value).toBe(true);

    fireEvent(streakToggle, 'valueChange', false);
    await waitFor(() => {
      expect(getByTestId('local-reminder-streak-toggle').props.value).toBe(false);
    });
    expect(
      await findByText(/Proteção de ofensiva pausada/i),
    ).toBeTruthy();
  });

  it('updates daily reminder time via quick preset and -15m / +15m steppers', async () => {
    const { getByTestId, getByLabelText } = renderRemindersCard(4);

    expect(getByTestId('local-reminder-daily-time').props.children).toBe('19:00');

    fireEvent.press(getByLabelText('Definir lembrete diário para 08:00'));
    await waitFor(() => {
      expect(getByTestId('local-reminder-daily-time').props.children).toBe('08:00');
    });

    fireEvent.press(getByTestId('local-reminder-daily-plus'));
    await waitFor(() => {
      expect(getByTestId('local-reminder-daily-time').props.children).toBe('08:15');
    });

    fireEvent.press(getByTestId('local-reminder-daily-minus'));
    await waitFor(() => {
      expect(getByTestId('local-reminder-daily-time').props.children).toBe('08:00');
    });
  });

  it('shows armed-for-today status banner when goal not completed and completed-today banner when done', async () => {
    const { getByText, unmount } = renderRemindersCard(3);
    expect(
      getByText('Alerta preventivo armado para hoje às 21:30.'),
    ).toBeTruthy();
    unmount();

    saveStudyRemindersConfig({
      dailyReminderEnabled: false,
      dailyReminderHour: 19,
      dailyReminderMinute: 0,
      streakProtectionEnabled: true,
      streakProtectionHour: 21,
      streakProtectionMinute: 30,
      lastCompletedDateKey: getLocalDateKey(new Date()),
      dailyNotificationId: null,
      streakNotificationId: null,
      updatedAt: new Date().toISOString(),
    });

    const completedRender = renderRemindersCard(3);
    expect(
      completedRender.getByText(
        'Meta de hoje concluída! O alerta preventivo foi adiado automaticamente para amanhã.',
      ),
    ).toBeTruthy();
  });

  it('shows permission warning banner when notification permission is denied', async () => {
    mockedGetPermissions.mockResolvedValueOnce({
      status: 'denied',
      granted: false,
    } as Awaited<ReturnType<typeof Notifications.getPermissionsAsync>>);
    mockedRequestPermissions.mockResolvedValueOnce({
      status: 'denied',
      granted: false,
    } as Awaited<ReturnType<typeof Notifications.requestPermissionsAsync>>);

    const { getByTestId, findByTestId } = renderRemindersCard(5);

    fireEvent(getByTestId('local-reminder-daily-toggle'), 'valueChange', true);

    const warning = await findByTestId('local-reminder-permission-warning');
    expect(warning).toBeTruthy();
  });
});

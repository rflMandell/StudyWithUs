import React from 'react';
import { fireEvent, render, waitFor } from '@testing-library/react-native';
import type { User } from '@studywithus/shared/types';

import { WidgetsPreviewCard } from '@/components/settings/WidgetsPreviewCard';
import {
  reloadNativeWidgets,
  syncNativeWidgetSnapshot,
} from '@/services/nativeBridge';
import * as widgetSyncService from '@/services/widgetSyncService';
import {
  buildWidgetSnapshot,
  DEFAULT_DAILY_GOAL_MINUTES,
  getDailyGoalMinutes,
  hasSnapshotMeaningfullyChanged,
  loadWidgetSnapshot,
  setDailyGoalMinutes,
  syncWidgetSnapshot,
  WIDGET_DAILY_GOAL_MINUTES_KEY,
  WIDGET_DEEP_LINKS,
  WIDGET_SNAPSHOT_STORAGE_KEY,
} from '@/services/widgetSyncService';
import { appStorage } from '@/storage/localStorage';
import { ThemeProvider } from '@/theme';

jest.mock('@/services/nativeBridge', () => ({
  syncNativeWidgetSnapshot: jest.fn(async () => true),
  reloadNativeWidgets: jest.fn(async () => true),
}));

const mockedSyncNative = jest.mocked(syncNativeWidgetSnapshot);
const mockedReloadNative = jest.mocked(reloadNativeWidgets);

const MOCK_USER: User = {
  id: 'user-widget-1',
  username: 'ana.silva',
  name: 'Ana Silva',
  email: 'ana@studywithus.app',
  isPrivate: false,
  globalRole: 'USER',
  status: 'ACTIVE',
  lifetimePoints: 420,
  currentStreak: 7,
  longestStreak: 14,
  createdAt: '2026-01-01T00:00:00.000Z',
};

function renderWidgetsPreviewCard(todayStudyMinutesOverride = 15) {
  return render(
    React.createElement(
      ThemeProvider,
      null,
      React.createElement(WidgetsPreviewCard, {
        user: MOCK_USER,
        todayStudyMinutesOverride,
      }),
    ),
  );
}

describe('widgetSyncService', () => {
  beforeEach(() => {
    appStorage.clearAll();
    jest.clearAllMocks();
    mockedSyncNative.mockResolvedValue(true);
    mockedReloadNative.mockResolvedValue(true);
  });

  describe('getDailyGoalMinutes / setDailyGoalMinutes', () => {
    it('returns default 30 minutes when unset or invalid', () => {
      expect(DEFAULT_DAILY_GOAL_MINUTES).toBe(30);
      expect(getDailyGoalMinutes()).toBe(30);

      appStorage.set(WIDGET_DAILY_GOAL_MINUTES_KEY, 'not-a-number');
      expect(getDailyGoalMinutes()).toBe(30);

      appStorage.set(WIDGET_DAILY_GOAL_MINUTES_KEY, '');
      expect(getDailyGoalMinutes()).toBe(30);
    });

    it('persists valid daily goal minutes', () => {
      expect(setDailyGoalMinutes(60)).toBe(60);
      expect(appStorage.getString(WIDGET_DAILY_GOAL_MINUTES_KEY)).toBe('60');
      expect(getDailyGoalMinutes()).toBe(60);
    });

    it('clamps daily goal minutes to 10..360', () => {
      expect(setDailyGoalMinutes(5)).toBe(10);
      expect(getDailyGoalMinutes()).toBe(10);

      expect(setDailyGoalMinutes(-45)).toBe(10);
      expect(getDailyGoalMinutes()).toBe(10);

      expect(setDailyGoalMinutes(500)).toBe(360);
      expect(getDailyGoalMinutes()).toBe(360);

      expect(setDailyGoalMinutes(44.6)).toBe(45);
      expect(getDailyGoalMinutes()).toBe(45);

      appStorage.set(WIDGET_DAILY_GOAL_MINUTES_KEY, '2');
      expect(getDailyGoalMinutes()).toBe(10);

      appStorage.set(WIDGET_DAILY_GOAL_MINUTES_KEY, '999');
      expect(getDailyGoalMinutes()).toBe(360);
    });
  });

  describe('buildWidgetSnapshot', () => {
    const fixedNow = new Date('2026-12-26T10:00:00.000Z');

    it('builds snapshot with streak, goal, minutes, deep links and dailyGoalCompleted=false below goal', () => {
      const snapshot = buildWidgetSnapshot({
        userName: '  Ana Silva  ',
        currentStreak: 7,
        longestStreak: 14,
        todayStudyMinutes: 15,
        dailyGoalMinutes: 30,
        now: fixedNow,
      });

      expect(snapshot).toEqual({
        version: 1,
        updatedAt: '2026-12-26T10:00:00.000Z',
        userName: 'Ana Silva',
        currentStreak: 7,
        longestStreak: 14,
        dailyGoalCompleted: false,
        todayStudyMinutes: 15,
        dailyGoalMinutes: 30,
        activePomodoro: null,
        deepLinks: {
          pomodoro: 'studywithus://pomodoro',
          checkin: 'studywithus://checkin',
          home: 'studywithus://',
        },
      });
      expect(snapshot.deepLinks).toEqual(WIDGET_DEEP_LINKS);
    });

    it('sets dailyGoalCompleted=true when todayStudyMinutes >= dailyGoalMinutes', () => {
      const exact = buildWidgetSnapshot({
        userName: 'Ana',
        currentStreak: 3,
        todayStudyMinutes: 30,
        dailyGoalMinutes: 30,
        now: fixedNow,
      });
      expect(exact.dailyGoalCompleted).toBe(true);

      const above = buildWidgetSnapshot({
        userName: 'Ana',
        currentStreak: 3,
        todayStudyMinutes: 45,
        dailyGoalMinutes: 30,
        now: fixedNow,
      });
      expect(above.dailyGoalCompleted).toBe(true);
    });

    it('sets dailyGoalCompleted=true when completedToday=true even below goal minutes', () => {
      const snapshot = buildWidgetSnapshot({
        userName: 'Ana',
        currentStreak: 5,
        todayStudyMinutes: 10,
        dailyGoalMinutes: 60,
        completedToday: true,
        now: fixedNow,
      });

      expect(snapshot.dailyGoalCompleted).toBe(true);
    });

    it('includes sanitized optional activePomodoro summary', () => {
      const snapshot = buildWidgetSnapshot({
        userName: 'Ana',
        currentStreak: 7,
        todayStudyMinutes: 25,
        dailyGoalMinutes: 30,
        activePomodoro: {
          phase: 'focus',
          status: 'running',
          endAt: '2026-12-26T10:25:00.000Z',
          remainingSeconds: 1500,
          subject: '  Algoritmos  ',
        },
        now: fixedNow,
      });

      expect(snapshot.activePomodoro).toEqual({
        phase: 'focus',
        status: 'running',
        endAt: '2026-12-26T10:25:00.000Z',
        remainingSeconds: 1500,
        subject: 'Algoritmos',
      });
    });

    it('ensures longestStreak is at least currentStreak and clamps blank subject to null', () => {
      const snapshot = buildWidgetSnapshot({
        userName: 'Rafael',
        currentStreak: 12,
        longestStreak: 5,
        todayStudyMinutes: 0,
        activePomodoro: {
          phase: 'shortBreak',
          status: 'paused',
          endAt: '',
          remainingSeconds: -10,
          subject: '   ',
        },
        now: fixedNow,
      });

      expect(snapshot.longestStreak).toBe(12);
      expect(snapshot.activePomodoro).toEqual({
        phase: 'shortBreak',
        status: 'paused',
        endAt: null,
        remainingSeconds: 0,
        subject: null,
      });
    });
  });

  describe('hasSnapshotMeaningfullyChanged', () => {
    const base = buildWidgetSnapshot({
      userName: 'Ana Silva',
      currentStreak: 7,
      longestStreak: 14,
      todayStudyMinutes: 20,
      dailyGoalMinutes: 30,
      now: new Date('2026-12-26T10:00:00.000Z'),
    });

    it('returns true when previous snapshot is null', () => {
      expect(hasSnapshotMeaningfullyChanged(null, base)).toBe(true);
    });

    it('ignores updatedAt-only differences', () => {
      const onlyTimeDiff = buildWidgetSnapshot({
        userName: 'Ana Silva',
        currentStreak: 7,
        longestStreak: 14,
        todayStudyMinutes: 20,
        dailyGoalMinutes: 30,
        now: new Date('2026-12-26T12:34:56.000Z'),
      });

      expect(onlyTimeDiff.updatedAt).not.toBe(base.updatedAt);
      expect(hasSnapshotMeaningfullyChanged(base, onlyTimeDiff)).toBe(false);
    });

    it('detects streak, goal, minutes, and pomodoro changes', () => {
      expect(
        hasSnapshotMeaningfullyChanged(base, {
          ...base,
          currentStreak: 8,
        }),
      ).toBe(true);

      expect(
        hasSnapshotMeaningfullyChanged(base, {
          ...base,
          dailyGoalMinutes: 60,
        }),
      ).toBe(true);

      expect(
        hasSnapshotMeaningfullyChanged(base, {
          ...base,
          todayStudyMinutes: 25,
        }),
      ).toBe(true);

      expect(
        hasSnapshotMeaningfullyChanged(base, {
          ...base,
          activePomodoro: {
            phase: 'focus',
            status: 'running',
            endAt: '2026-12-26T10:25:00.000Z',
            remainingSeconds: 1500,
            subject: 'Cálculo I',
          },
        }),
      ).toBe(true);
    });
  });

  describe('syncWidgetSnapshot', () => {
    const baseInput = {
      userName: 'Ana Silva',
      currentStreak: 7,
      longestStreak: 14,
      todayStudyMinutes: 20,
      dailyGoalMinutes: 30,
      now: new Date('2026-12-26T10:00:00.000Z'),
    };

    it('persists snapshot under WIDGET_SNAPSHOT_STORAGE_KEY and triggers native sync and reload', async () => {
      const result = await syncWidgetSnapshot(baseInput);

      expect(result.skippedUnchanged).toBe(false);
      expect(result.syncedNative).toBe(true);

      const raw = appStorage.getString(WIDGET_SNAPSHOT_STORAGE_KEY);
      expect(raw).not.toBeNull();
      expect(raw).toBe(JSON.stringify(result.snapshot));
      expect(loadWidgetSnapshot()).toEqual(result.snapshot);

      expect(mockedSyncNative).toHaveBeenCalledTimes(1);
      expect(mockedSyncNative).toHaveBeenCalledWith(JSON.stringify(result.snapshot));
      expect(mockedReloadNative).toHaveBeenCalledTimes(1);
    });

    it('skips native sync when snapshot has not meaningfully changed', async () => {
      await syncWidgetSnapshot(baseInput);
      jest.clearAllMocks();

      const second = await syncWidgetSnapshot({
        ...baseInput,
        now: new Date('2026-12-26T10:05:00.000Z'),
      });

      expect(second.skippedUnchanged).toBe(true);
      expect(second.syncedNative).toBe(false);
      expect(mockedSyncNative).not.toHaveBeenCalled();
      expect(mockedReloadNative).not.toHaveBeenCalled();
    });

    it('forces native sync when force=true even when unchanged', async () => {
      await syncWidgetSnapshot(baseInput);
      jest.clearAllMocks();

      const forced = await syncWidgetSnapshot(
        {
          ...baseInput,
          now: new Date('2026-12-26T10:10:00.000Z'),
        },
        { force: true },
      );

      expect(forced.skippedUnchanged).toBe(false);
      expect(forced.syncedNative).toBe(true);
      expect(mockedSyncNative).toHaveBeenCalledTimes(1);
      expect(mockedSyncNative).toHaveBeenCalledWith(JSON.stringify(forced.snapshot));
      expect(mockedReloadNative).toHaveBeenCalledTimes(1);
    });
  });
});

describe('WidgetsPreviewCard', () => {
  beforeEach(() => {
    appStorage.clearAll();
    jest.clearAllMocks();
    mockedSyncNative.mockResolvedValue(true);
    mockedReloadNative.mockResolvedValue(true);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('renders both compact and medium previews with streak and progress', () => {
    const { getByTestId, getByText } = renderWidgetsPreviewCard(15);

    expect(getByTestId('widget-preview-compact')).toBeTruthy();
    expect(getByTestId('widget-preview-medium')).toBeTruthy();
    expect(getByText('7')).toBeTruthy();
    expect(getByText('7d')).toBeTruthy();
    expect(getByText('15/30 min')).toBeTruthy();
    expect(getByText('15 de 30 min hoje')).toBeTruthy();
    expect(getByText('50%')).toBeTruthy();
  });

  it('persists new daily goal and updates preview when selecting widget-goal-option-60', () => {
    const { getByTestId, getByText } = renderWidgetsPreviewCard(15);

    fireEvent.press(getByTestId('widget-goal-option-60'));

    expect(getDailyGoalMinutes()).toBe(60);
    expect(appStorage.getString(WIDGET_DAILY_GOAL_MINUTES_KEY)).toBe('60');
    expect(getByText('15/60 min')).toBeTruthy();
    expect(getByText('15 de 60 min hoje')).toBeTruthy();
    expect(getByText('25%')).toBeTruthy();
  });

  it('calls syncWidgetSnapshot with force=true and displays widget-sync-feedback', async () => {
    const syncSpy = jest.spyOn(widgetSyncService, 'syncWidgetSnapshot');
    const { getByTestId, getByText } = renderWidgetsPreviewCard(15);

    expect(getByText('Sincronizar widgets agora')).toBeTruthy();
    fireEvent.press(getByTestId('sync-widgets-now-button'));

    await waitFor(() => {
      expect(getByTestId('widget-sync-feedback')).toBeTruthy();
    });

    expect(syncSpy).toHaveBeenCalledTimes(1);
    expect(syncSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        userName: 'Ana Silva',
        currentStreak: 7,
        longestStreak: 14,
        todayStudyMinutes: 15,
        dailyGoalMinutes: 30,
        completedToday: false,
      }),
      { force: true },
    );
    expect(getByText('Widgets sincronizados com a tela inicial.')).toBeTruthy();
  });
});

import { NativeModules, Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import type { Checkin } from '@studywithus/shared/types';

import {
  isNativeBridgeAvailable,
  startAndroidForegroundTimer,
  startPomodoroLiveActivity,
  stopAndroidForegroundTimer,
  stopPomodoroLiveActivity,
  updateAndroidForegroundTimer,
  updatePomodoroLiveActivity,
} from '@/services/nativeBridge';
import {
  DEFAULT_POMODORO_CONFIG,
  POMODORO_ANDROID_CHANNEL_ID,
  buildPomodoroCheckinPayload,
  cancelPomodoroEndNotification,
  completeCurrentFocusEarly,
  computeRemainingSeconds,
  createInitialPomodoroState,
  formatCountdown,
  getMatchingPresetId,
  getNextPhase,
  getTodayFocusedMinutes,
  normalizePomodoroConfig,
  pausePomodoroState,
  reconcilePomodoroState,
  recordCompletedFocusSession,
  resumePomodoroState,
  schedulePomodoroEndNotification,
  startPomodoroState,
  submitPomodoroCheckin,
  syncPomodoroNativeActivity,
  type CompletedPomodoroSession,
  type PomodoroConfig,
} from '@/services/pomodoroService';
import { createMemoryKeyValueStore } from '@/storage/localStorage';

const AUTHOR = {
  id: 'user-1',
  username: 'ana.silva',
  name: 'Ana Silva',
  avatarUrl: null,
  level: 3,
  title: 'Focada',
  avatarBorder: undefined,
};

function makeCheckin(overrides: Partial<Checkin> = {}): Checkin {
  return {
    id: 'checkin-1',
    userId: 'user-1',
    communityId: 'comm-1',
    caption: 'Concluí 25 min de foco em Cálculo II com o Pomodoro do StudyWithUs.',
    countsAsCheckin: true,
    createdAt: '2026-12-26T12:00:00.000Z',
    updatedAt: '2026-12-26T12:00:00.000Z',
    ...overrides,
  };
}

function makeCompletedSession(
  overrides: Partial<CompletedPomodoroSession> = {},
): CompletedPomodoroSession {
  return {
    id: 'pomodoro-1700000000000-25',
    idempotencyKey: 'pomodoro-1700000000000-25',
    startedAt: 1_700_000_000_000,
    completedAt: 1_700_001_500_000,
    durationMinutes: 25,
    subject: 'Cálculo II',
    communityId: 'comm-1',
    communityName: 'Engenharia',
    checkinPublished: false,
    checkinQueuedOffline: false,
    ...overrides,
  };
}

describe('pomodoroService', () => {
  const originalPlatformOS = Platform.OS;
  const originalNativeModule = (NativeModules as Record<string, unknown>).StudyWithUsNative;

  afterEach(() => {
    Object.defineProperty(Platform, 'OS', {
      configurable: true,
      value: originalPlatformOS,
    });
    if (originalNativeModule === undefined) {
      delete (NativeModules as Record<string, unknown>).StudyWithUsNative;
    } else {
      (NativeModules as Record<string, unknown>).StudyWithUsNative = originalNativeModule;
    }
    jest.restoreAllMocks();
  });

  describe('pure wall-clock timing & background reconciliation', () => {
    it('computes remaining seconds from startedAt/endAt without setInterval', () => {
      const t0 = 1_700_000_000_000;
      const initial = createInitialPomodoroState(DEFAULT_POMODORO_CONFIG, t0);
      expect(computeRemainingSeconds(initial, t0)).toBe(1500);

      const running = startPomodoroState(initial, DEFAULT_POMODORO_CONFIG, t0);
      expect(running.startedAt).toBe(t0);
      expect(running.endAt).toBe(t0 + 25 * 60 * 1000);
      expect(computeRemainingSeconds(running, t0 + 125_000)).toBe(1375);
      expect(computeRemainingSeconds(running, t0 + 125_100)).toBe(1375);

      const completed = { ...running, status: 'completed' as const, endAt: null };
      expect(computeRemainingSeconds(completed, t0)).toBe(0);
    });

    it('keeps timer running with 900s left after 10 min in background during a 25-min focus', () => {
      const t0 = 1_700_000_000_000;
      const base = {
        ...createInitialPomodoroState(DEFAULT_POMODORO_CONFIG, t0),
        subject: 'Direito Civil',
      };
      const running = startPomodoroState(base, DEFAULT_POMODORO_CONFIG, t0);

      const after10Min = t0 + 10 * 60 * 1000;
      const result = reconcilePomodoroState(running, DEFAULT_POMODORO_CONFIG, after10Min);

      expect(result.justCompleted).toBe(false);
      expect(result.completedSession).toBeNull();
      expect(result.state.status).toBe('running');
      expect(result.state.remainingSeconds).toBe(900);
      expect(computeRemainingSeconds(result.state, after10Min)).toBe(900);
    });

    it('completes focus after 30 min in background, increments cycles, creates deterministic idempotencyKey, and records history', () => {
      const store = createMemoryKeyValueStore();
      const t0 = new Date(2026, 11, 26, 10, 0, 0).getTime();
      const base = {
        ...createInitialPomodoroState(DEFAULT_POMODORO_CONFIG, t0),
        subject: 'Algoritmos',
        communityId: 'comm-1',
        communityName: 'Computação',
      };
      const running = startPomodoroState(base, DEFAULT_POMODORO_CONFIG, t0);

      const after30Min = t0 + 30 * 60 * 1000;
      const result = reconcilePomodoroState(running, DEFAULT_POMODORO_CONFIG, after30Min);

      expect(result.justCompleted).toBe(true);
      expect(result.state.status).toBe('completed');
      expect(result.state.endAt).toBeNull();
      expect(result.state.remainingSeconds).toBe(0);
      expect(result.state.completedFocusCycles).toBe(1);

      const expectedKey = `pomodoro-${t0}-25`;
      expect(result.completedSession).not.toBeNull();
      expect(result.completedSession?.idempotencyKey).toBe(expectedKey);
      expect(result.state.lastCompletedSession?.idempotencyKey).toBe(expectedKey);
      expect(result.completedSession?.completedAt).toBe(t0 + 25 * 60 * 1000);
      expect(result.completedSession?.durationMinutes).toBe(25);
      expect(result.completedSession?.subject).toBe('Algoritmos');
      expect(result.completedSession?.communityId).toBe('comm-1');

      const completedSession = result.completedSession!;
      recordCompletedFocusSession(completedSession, store);
      // Duplicate record is idempotent.
      const entries = recordCompletedFocusSession(completedSession, store);
      expect(entries).toHaveLength(1);
      expect(getTodayFocusedMinutes(new Date(after30Min), store)).toBe(25);
    });

    it('preserves elapsed time across pause and resume by recalculating endAt', () => {
      const t0 = 1_700_000_000_000;
      const running = startPomodoroState(
        createInitialPomodoroState(DEFAULT_POMODORO_CONFIG, t0),
        DEFAULT_POMODORO_CONFIG,
        t0,
      );

      // Pause after 7 minutes (420s elapsed, 1080s remaining)
      const pauseAt = t0 + 7 * 60 * 1000;
      const paused = pausePomodoroState(running, pauseAt);
      expect(paused.status).toBe('paused');
      expect(paused.endAt).toBeNull();
      expect(paused.remainingSeconds).toBe(1080);

      // Wait 12 minutes while paused; remaining stays 1080s
      const resumeAt = pauseAt + 12 * 60 * 1000;
      expect(computeRemainingSeconds(paused, resumeAt)).toBe(1080);

      const resumed = resumePomodoroState(paused, resumeAt);
      expect(resumed.status).toBe('running');
      expect(resumed.startedAt).toBe(t0);
      expect(resumed.endAt).toBe(resumeAt + 1080 * 1000);
      expect(computeRemainingSeconds(resumed, resumeAt + 80 * 1000)).toBe(1000);
    });
  });

  describe('phase cycling & early completion', () => {
    it('cycles focus -> shortBreak -> focus -> ... -> longBreak after cyclesBeforeLongBreak', () => {
      const config: PomodoroConfig = {
        ...DEFAULT_POMODORO_CONFIG,
        cyclesBeforeLongBreak: 4,
      };

      expect(getNextPhase('focus', 1, config)).toBe('shortBreak');
      expect(getNextPhase('shortBreak', 1, config)).toBe('focus');
      expect(getNextPhase('focus', 2, config)).toBe('shortBreak');
      expect(getNextPhase('shortBreak', 2, config)).toBe('focus');
      expect(getNextPhase('focus', 3, config)).toBe('shortBreak');
      expect(getNextPhase('shortBreak', 3, config)).toBe('focus');
      expect(getNextPhase('focus', 4, config)).toBe('longBreak');
      expect(getNextPhase('longBreak', 4, config)).toBe('focus');
    });

    it('rejects completeCurrentFocusEarly when < 60s elapsed and completes when >= 60s elapsed', () => {
      const t0 = 1_700_000_000_000;
      const running = startPomodoroState(
        createInitialPomodoroState(DEFAULT_POMODORO_CONFIG, t0),
        DEFAULT_POMODORO_CONFIG,
        t0,
      );

      const tooEarly = completeCurrentFocusEarly(
        running,
        DEFAULT_POMODORO_CONFIG,
        t0 + 59_000,
      );
      expect(tooEarly.justCompleted).toBe(false);
      expect(tooEarly.completedSession).toBeNull();
      expect(tooEarly.state.status).toBe('running');

      const valid = completeCurrentFocusEarly(
        running,
        DEFAULT_POMODORO_CONFIG,
        t0 + 185_000,
      );
      expect(valid.justCompleted).toBe(true);
      expect(valid.state.status).toBe('completed');
      expect(valid.state.completedFocusCycles).toBe(1);
      expect(valid.completedSession?.durationMinutes).toBe(3);
      expect(valid.completedSession?.idempotencyKey).toBe(`pomodoro-${t0}-3`);
    });
  });

  describe('config normalization, presets & countdown formatting', () => {
    it('clamps out-of-range values in normalizePomodoroConfig', () => {
      const clampedLow = normalizePomodoroConfig({
        focusMinutes: 0,
        shortBreakMinutes: -5,
        longBreakMinutes: 2,
        cyclesBeforeLongBreak: 1,
      });
      expect(clampedLow.focusMinutes).toBe(1);
      expect(clampedLow.shortBreakMinutes).toBe(1);
      expect(clampedLow.longBreakMinutes).toBe(5);
      expect(clampedLow.cyclesBeforeLongBreak).toBe(2);

      const clampedHigh = normalizePomodoroConfig({
        focusMinutes: 999,
        shortBreakMinutes: 120,
        longBreakMinutes: 240,
        cyclesBeforeLongBreak: 20,
      });
      expect(clampedHigh.focusMinutes).toBe(120);
      expect(clampedHigh.shortBreakMinutes).toBe(30);
      expect(clampedHigh.longBreakMinutes).toBe(60);
      expect(clampedHigh.cyclesBeforeLongBreak).toBe(8);
    });

    it('matches classic, deep, sprint, and custom presets', () => {
      expect(
        getMatchingPresetId({
          ...DEFAULT_POMODORO_CONFIG,
          focusMinutes: 25,
          shortBreakMinutes: 5,
          longBreakMinutes: 15,
          cyclesBeforeLongBreak: 4,
        }),
      ).toBe('classic');

      expect(
        getMatchingPresetId({
          ...DEFAULT_POMODORO_CONFIG,
          focusMinutes: 50,
          shortBreakMinutes: 10,
          longBreakMinutes: 20,
          cyclesBeforeLongBreak: 3,
        }),
      ).toBe('deep');

      expect(
        getMatchingPresetId({
          ...DEFAULT_POMODORO_CONFIG,
          focusMinutes: 15,
          shortBreakMinutes: 3,
          longBreakMinutes: 10,
          cyclesBeforeLongBreak: 4,
        }),
      ).toBe('sprint');

      expect(
        getMatchingPresetId({
          ...DEFAULT_POMODORO_CONFIG,
          focusMinutes: 40,
          shortBreakMinutes: 8,
          longBreakMinutes: 15,
          cyclesBeforeLongBreak: 4,
        }),
      ).toBe('custom');
    });

    it('formats countdowns as MM:SS and HH:MM:SS', () => {
      expect(formatCountdown(0)).toBe('00:00');
      expect(formatCountdown(65)).toBe('01:05');
      expect(formatCountdown(1500)).toBe('25:00');
      expect(formatCountdown(3600)).toBe('01:00:00');
      expect(formatCountdown(3661)).toBe('01:01:01');
      expect(formatCountdown(-10)).toBe('00:00');
    });
  });

  describe('local notifications', () => {
    it('schedules a DATE notification with POMODORO_COMPLETE payload and cancels it on stop', async () => {
      const t0 = 1_700_000_000_000;
      const running = startPomodoroState(
        {
          ...createInitialPomodoroState(DEFAULT_POMODORO_CONFIG, t0),
          subject: 'Biologia',
        },
        DEFAULT_POMODORO_CONFIG,
        t0,
      );

      const notifId = await schedulePomodoroEndNotification(running, t0);
      expect(notifId).toBeTruthy();

      expect(Notifications.scheduleNotificationAsync).toHaveBeenCalledWith(
        expect.objectContaining({
          content: expect.objectContaining({
            data: expect.objectContaining({
              type: 'POMODORO_COMPLETE',
              url: 'studywithus://pomodoro',
              phase: 'focus',
            }),
          }),
          trigger: expect.objectContaining({
            type: Notifications.SchedulableTriggerInputTypes.DATE,
            date: new Date(running.endAt!),
            channelId: POMODORO_ANDROID_CHANNEL_ID,
          }),
        }),
      );

      await cancelPomodoroEndNotification(notifId);
      expect(Notifications.cancelScheduledNotificationAsync).toHaveBeenCalledWith(notifId);
    });

    it('returns null when state is not running or endAt is in the past', async () => {
      const t0 = 1_700_000_000_000;
      const idle = createInitialPomodoroState(DEFAULT_POMODORO_CONFIG, t0);
      expect(await schedulePomodoroEndNotification(idle, t0)).toBeNull();

      const expired = startPomodoroState(idle, DEFAULT_POMODORO_CONFIG, t0 - 3_600_000);
      expect(await schedulePomodoroEndNotification(expired, t0)).toBeNull();
    });
  });

  describe('native bridge (iOS Live Activity & Android Foreground Service)', () => {
    it('no-ops gracefully when NativeModules.StudyWithUsNative is missing', async () => {
      delete (NativeModules as Record<string, unknown>).StudyWithUsNative;
      expect(isNativeBridgeAvailable()).toBe(false);

      Object.defineProperty(Platform, 'OS', { configurable: true, value: 'ios' });
      const livePayload = {
        phase: 'focus' as const,
        startedAtMs: 1000,
        endAtMs: 2000,
        totalSeconds: 1500,
        isPaused: false,
        pausedRemainingSeconds: 1500,
        subject: 'Física',
        communityName: null,
      };
      expect(await startPomodoroLiveActivity(livePayload)).toEqual({
        supported: false,
        activityId: null,
      });
      expect(await updatePomodoroLiveActivity('act-1', livePayload)).toBe(false);
      expect(await stopPomodoroLiveActivity('act-1')).toBe(false);

      Object.defineProperty(Platform, 'OS', { configurable: true, value: 'android' });
      const androidPayload = {
        title: 'Foco · Física',
        body: 'Em andamento · 25:00 restantes',
        phase: 'focus' as const,
        endAtMs: 2000,
        remainingSeconds: 1500,
        isPaused: false,
        deepLinkUrl: 'studywithus://pomodoro',
      };
      expect(await startAndroidForegroundTimer(androidPayload)).toBe(false);
      expect(await updateAndroidForegroundTimer(androidPayload)).toBe(false);
      expect(await stopAndroidForegroundTimer()).toBe(false);
    });

    it('invokes iOS Live Activity start, update, and stop via syncPomodoroNativeActivity', async () => {
      const mockStart = jest.fn(async () => ({ supported: true, activityId: 'live-123' }));
      const mockUpdate = jest.fn(async () => true);
      const mockStop = jest.fn(async () => true);

      Object.defineProperty(Platform, 'OS', { configurable: true, value: 'ios' });
      (NativeModules as Record<string, unknown>).StudyWithUsNative = {
        startPomodoroLiveActivity: mockStart,
        updatePomodoroLiveActivity: mockUpdate,
        stopPomodoroLiveActivity: mockStop,
      };

      const t0 = Date.now();
      const running = startPomodoroState(
        {
          ...createInitialPomodoroState(DEFAULT_POMODORO_CONFIG, t0),
          subject: 'Química',
        },
        DEFAULT_POMODORO_CONFIG,
        t0,
      );

      const startedId = await syncPomodoroNativeActivity(running);
      expect(startedId).toBe('live-123');
      expect(mockStart).toHaveBeenCalledTimes(1);

      const paused = pausePomodoroState(
        { ...running, nativeActivityId: startedId },
        t0 + 60_000,
      );
      const updatedId = await syncPomodoroNativeActivity(paused);
      expect(updatedId).toBe('live-123');
      expect(mockUpdate).toHaveBeenCalledWith(
        'live-123',
        expect.objectContaining({
          phase: 'focus',
          isPaused: true,
          subject: 'Química',
        }),
      );

      const stoppedId = await syncPomodoroNativeActivity({
        ...paused,
        status: 'idle',
        nativeActivityId: 'live-123',
      });
      expect(stoppedId).toBeNull();
      expect(mockStop).toHaveBeenCalledWith('live-123');
    });

    it('invokes Android Foreground Service start, update, and stop via syncPomodoroNativeActivity', async () => {
      const mockStart = jest.fn(async () => true);
      const mockUpdate = jest.fn(async () => true);
      const mockStop = jest.fn(async () => true);

      Object.defineProperty(Platform, 'OS', { configurable: true, value: 'android' });
      (NativeModules as Record<string, unknown>).StudyWithUsNative = {
        startAndroidForegroundTimer: mockStart,
        updateAndroidForegroundTimer: mockUpdate,
        stopAndroidForegroundTimer: mockStop,
      };

      const t0 = Date.now();
      const running = startPomodoroState(
        {
          ...createInitialPomodoroState(DEFAULT_POMODORO_CONFIG, t0),
          subject: 'História',
        },
        DEFAULT_POMODORO_CONFIG,
        t0,
      );

      const startedId = await syncPomodoroNativeActivity(running);
      expect(startedId).toBe('android-foreground-timer');
      expect(mockStart).toHaveBeenCalledWith(
        expect.objectContaining({
          phase: 'focus',
          deepLinkUrl: 'studywithus://pomodoro',
          isPaused: false,
        }),
      );

      const paused = pausePomodoroState(
        { ...running, nativeActivityId: startedId },
        t0 + 60_000,
      );
      const updatedId = await syncPomodoroNativeActivity(paused);
      expect(updatedId).toBe('android-foreground-timer');
      expect(mockUpdate).toHaveBeenCalledWith(
        expect.objectContaining({
          phase: 'focus',
          isPaused: true,
        }),
      );

      const stoppedId = await syncPomodoroNativeActivity({
        ...paused,
        status: 'idle',
        nativeActivityId: 'android-foreground-timer',
      });
      expect(stoppedId).toBeNull();
      expect(mockStop).toHaveBeenCalledTimes(1);
    });
  });

  describe('one-tap check-in conversion', () => {
    it('builds expected check-in payload with pomodoro tag', () => {
      const session = makeCompletedSession();
      const payload = buildPomodoroCheckinPayload(session);

      expect(payload).toEqual(
        expect.objectContaining({
          subject: 'Cálculo II',
          durationMinutes: 25,
          communityId: 'comm-1',
          countsAsCheckin: true,
          tags: ['pomodoro'],
        }),
      );
      expect(payload.caption).toContain('25 min');
      expect(payload.caption).toContain('Cálculo II');
    });

    it('publishes online using createCheckinFn and session idempotencyKey', async () => {
      const session = makeCompletedSession();
      const mockCreate = jest.fn(async () => makeCheckin());
      const mockEnqueue = jest.fn();

      const result = await submitPomodoroCheckin(session, {
        isOnline: true,
        createCheckinFn: mockCreate,
        enqueueCheckinFn: mockEnqueue,
        author: AUTHOR,
      });

      expect(result.status).toBe('published');
      expect(mockCreate).toHaveBeenCalledWith(
        expect.objectContaining({
          subject: 'Cálculo II',
          durationMinutes: 25,
          communityId: 'comm-1',
          countsAsCheckin: true,
          tags: ['pomodoro'],
        }),
        session.idempotencyKey,
      );
      expect(mockEnqueue).not.toHaveBeenCalled();
    });

    it('queues offline preserving the exact session idempotencyKey', async () => {
      const session = makeCompletedSession();
      const mockCreate = jest.fn();
      const mockEnqueue = jest.fn();

      const result = await submitPomodoroCheckin(session, {
        isOnline: false,
        createCheckinFn: mockCreate,
        enqueueCheckinFn: mockEnqueue,
        author: AUTHOR,
      });

      expect(result.status).toBe('queued');
      expect(mockCreate).not.toHaveBeenCalled();
      expect(mockEnqueue).toHaveBeenCalledWith(
        expect.objectContaining({
          idempotencyKey: session.idempotencyKey,
          communityName: 'Engenharia',
          author: AUTHOR,
          payload: expect.objectContaining({
            subject: 'Cálculo II',
            durationMinutes: 25,
            communityId: 'comm-1',
            countsAsCheckin: true,
            tags: ['pomodoro'],
          }),
        }),
      );
    });

    it('falls back to offline queue on transient network error (no status or 503)', async () => {
      const session = makeCompletedSession();
      const mockEnqueue = jest.fn();

      const noStatusCreate = jest.fn(async () => {
        throw new Error('Network Error');
      });
      const resNoStatus = await submitPomodoroCheckin(session, {
        isOnline: true,
        createCheckinFn: noStatusCreate,
        enqueueCheckinFn: mockEnqueue,
        author: AUTHOR,
      });
      expect(resNoStatus.status).toBe('queued');
      expect(mockEnqueue).toHaveBeenCalledWith(
        expect.objectContaining({ idempotencyKey: session.idempotencyKey }),
      );

      mockEnqueue.mockClear();
      const status503Create = jest.fn(async () => {
        throw { response: { status: 503, data: { message: 'Service Unavailable' } } };
      });
      const res503 = await submitPomodoroCheckin(session, {
        isOnline: true,
        createCheckinFn: status503Create,
        enqueueCheckinFn: mockEnqueue,
        author: AUTHOR,
      });
      expect(res503.status).toBe('queued');
      expect(mockEnqueue).toHaveBeenCalledWith(
        expect.objectContaining({ idempotencyKey: session.idempotencyKey }),
      );
    });

    it('returns error on non-transient 4xx failure without enqueuing', async () => {
      const session = makeCompletedSession();
      const mockEnqueue = jest.fn();
      const status400Create = jest.fn(async () => {
        throw { response: { status: 400, data: { message: 'Dados inválidos.' } } };
      });

      const result = await submitPomodoroCheckin(session, {
        isOnline: true,
        createCheckinFn: status400Create,
        enqueueCheckinFn: mockEnqueue,
        author: AUTHOR,
      });

      expect(result.status).toBe('error');
      expect(result.error).toBe('Dados inválidos.');
      expect(mockEnqueue).not.toHaveBeenCalled();
    });

    it('guards against duplicate submission when already published or queued', async () => {
      const mockCreate = jest.fn();
      const mockEnqueue = jest.fn();

      const publishedRes = await submitPomodoroCheckin(
        makeCompletedSession({ checkinPublished: true }),
        {
          isOnline: true,
          createCheckinFn: mockCreate,
          enqueueCheckinFn: mockEnqueue,
          author: AUTHOR,
        },
      );
      expect(publishedRes.status).toBe('already_submitted');

      const queuedRes = await submitPomodoroCheckin(
        makeCompletedSession({ checkinQueuedOffline: true }),
        {
          isOnline: true,
          createCheckinFn: mockCreate,
          enqueueCheckinFn: mockEnqueue,
          author: AUTHOR,
        },
      );
      expect(queuedRes.status).toBe('already_submitted');
      expect(mockCreate).not.toHaveBeenCalled();
      expect(mockEnqueue).not.toHaveBeenCalled();
    });
  });
});

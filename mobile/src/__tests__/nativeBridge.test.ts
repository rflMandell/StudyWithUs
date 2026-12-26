import { NativeModules, Platform } from 'react-native';

import {
  isNativeBridgeAvailable,
  reloadNativeWidgets,
  startAndroidForegroundTimer,
  startPomodoroLiveActivity,
  stopAndroidForegroundTimer,
  stopPomodoroLiveActivity,
  syncNativeWidgetSnapshot,
  updateAndroidForegroundTimer,
  updatePomodoroLiveActivity,
  type AndroidForegroundTimerPayload,
  type LiveActivityPayload,
} from '@/services/nativeBridge';

const LIVE_PAYLOAD: LiveActivityPayload = {
  phase: 'focus',
  startedAtMs: 1_700_000_000_000,
  endAtMs: 1_700_001_500_000,
  totalSeconds: 1500,
  isPaused: false,
  pausedRemainingSeconds: 1500,
  subject: 'Física',
  communityName: 'Engenharia',
};

const ANDROID_PAYLOAD: AndroidForegroundTimerPayload = {
  title: 'Foco · Física',
  body: '25:00 restantes',
  phase: 'focus',
  endAtMs: 1_700_001_500_000,
  remainingSeconds: 1500,
  isPaused: false,
  deepLinkUrl: 'studywithus://pomodoro',
};

describe('nativeBridge', () => {
  const originalPlatformOS = Platform.OS;
  const originalNativeModule = (NativeModules as Record<string, unknown>).StudyWithUsNative;

  const setPlatform = (os: 'ios' | 'android' | 'web') => {
    Object.defineProperty(Platform, 'OS', {
      configurable: true,
      value: os,
    });
  };

  afterEach(() => {
    setPlatform(originalPlatformOS as 'ios' | 'android' | 'web');
    if (originalNativeModule === undefined) {
      delete (NativeModules as Record<string, unknown>).StudyWithUsNative;
    } else {
      (NativeModules as Record<string, unknown>).StudyWithUsNative = originalNativeModule;
    }
    jest.restoreAllMocks();
  });

  describe('availability & missing native module fallbacks', () => {
    it('returns false/unsupported when StudyWithUsNative is unavailable or on web', async () => {
      delete (NativeModules as Record<string, unknown>).StudyWithUsNative;
      setPlatform('ios');
      expect(isNativeBridgeAvailable()).toBe(false);
      expect(await startPomodoroLiveActivity(LIVE_PAYLOAD)).toEqual({
        supported: false,
        activityId: null,
      });
      expect(await updatePomodoroLiveActivity('id-1', LIVE_PAYLOAD)).toBe(false);
      expect(await stopPomodoroLiveActivity('id-1')).toBe(false);
      expect(await syncNativeWidgetSnapshot('{"version":1}')).toBe(false);
      expect(await reloadNativeWidgets()).toBe(false);

      setPlatform('android');
      expect(await startAndroidForegroundTimer(ANDROID_PAYLOAD)).toBe(false);
      expect(await updateAndroidForegroundTimer(ANDROID_PAYLOAD)).toBe(false);
      expect(await stopAndroidForegroundTimer()).toBe(false);

      (NativeModules as Record<string, unknown>).StudyWithUsNative = {
        syncWidgetData: jest.fn(async () => true),
      };
      setPlatform('web');
      expect(isNativeBridgeAvailable()).toBe(false);
      expect(await syncNativeWidgetSnapshot('{"version":1}')).toBe(false);
      expect(await reloadNativeWidgets()).toBe(false);
    });
  });

  describe('iOS Live Activity dual naming conventions', () => {
    it('uses legacy startPomodoroLiveActivity/updatePomodoroLiveActivity/stopPomodoroLiveActivity when present', async () => {
      setPlatform('ios');
      const startLegacy = jest.fn(async () => ({ supported: true, activityId: 'legacy-1' }));
      const startNative = jest.fn(async () => 'native-1');
      const updateLegacy = jest.fn(async () => true);
      const updateNative = jest.fn(async () => true);
      const stopLegacy = jest.fn(async () => true);
      const stopNative = jest.fn(async () => true);

      (NativeModules as Record<string, unknown>).StudyWithUsNative = {
        startPomodoroLiveActivity: startLegacy,
        startLiveActivity: startNative,
        updatePomodoroLiveActivity: updateLegacy,
        updateLiveActivity: updateNative,
        stopPomodoroLiveActivity: stopLegacy,
        endLiveActivity: stopNative,
      };

      expect(await startPomodoroLiveActivity(LIVE_PAYLOAD)).toEqual({
        supported: true,
        activityId: 'legacy-1',
      });
      expect(startLegacy).toHaveBeenCalledWith(LIVE_PAYLOAD);
      expect(startNative).not.toHaveBeenCalled();

      expect(await updatePomodoroLiveActivity('legacy-1', LIVE_PAYLOAD)).toBe(true);
      expect(updateLegacy).toHaveBeenCalledWith('legacy-1', LIVE_PAYLOAD);
      expect(updateNative).not.toHaveBeenCalled();

      expect(await stopPomodoroLiveActivity('legacy-1')).toBe(true);
      expect(stopLegacy).toHaveBeenCalledWith('legacy-1');
      expect(stopNative).not.toHaveBeenCalled();
    });

    it('falls back to iOS StudyWithUsNativeModule.m names (startLiveActivity/updateLiveActivity/endLiveActivity)', async () => {
      setPlatform('ios');
      const startLiveActivity = jest.fn(async () => '  ios-activity-42  ');
      const updateLiveActivity = jest.fn(async () => true);
      const endLiveActivity = jest.fn(async () => true);

      (NativeModules as Record<string, unknown>).StudyWithUsNative = {
        startLiveActivity,
        updateLiveActivity,
        endLiveActivity,
      };

      expect(await startPomodoroLiveActivity(LIVE_PAYLOAD)).toEqual({
        supported: true,
        activityId: 'ios-activity-42',
      });
      expect(startLiveActivity).toHaveBeenCalledWith(LIVE_PAYLOAD);

      expect(await updatePomodoroLiveActivity('ios-activity-42', LIVE_PAYLOAD)).toBe(true);
      expect(updateLiveActivity).toHaveBeenCalledWith('ios-activity-42', LIVE_PAYLOAD);

      expect(await stopPomodoroLiveActivity()).toBe(true);
      expect(endLiveActivity).toHaveBeenCalledWith(null);
    });

    it('handles blank string, undefined result, false return, and exceptions safely', async () => {
      setPlatform('ios');
      (NativeModules as Record<string, unknown>).StudyWithUsNative = {
        startLiveActivity: jest.fn(async () => '   '),
        updateLiveActivity: jest.fn(async () => false),
        endLiveActivity: jest.fn(async () => {
          throw new Error('native crash');
        }),
      };

      expect(await startPomodoroLiveActivity(LIVE_PAYLOAD)).toEqual({
        supported: true,
        activityId: null,
      });
      expect(await updatePomodoroLiveActivity('id', LIVE_PAYLOAD)).toBe(false);
      expect(await stopPomodoroLiveActivity('id')).toBe(false);

      (NativeModules as Record<string, unknown>).StudyWithUsNative = {
        startLiveActivity: jest.fn(async () => undefined),
        updateLiveActivity: jest.fn(async () => {
          throw new Error('update failed');
        }),
      };
      expect(await startPomodoroLiveActivity(LIVE_PAYLOAD)).toEqual({
        supported: true,
        activityId: null,
      });
      expect(await updatePomodoroLiveActivity('id', LIVE_PAYLOAD)).toBe(false);

      (NativeModules as Record<string, unknown>).StudyWithUsNative = {
        startLiveActivity: jest.fn(async () => {
          throw new Error('disabled');
        }),
      };
      expect(await startPomodoroLiveActivity(LIVE_PAYLOAD)).toEqual({
        supported: false,
        activityId: null,
      });
    });

    it('no-ops Live Activity methods on Android', async () => {
      setPlatform('android');
      const startLiveActivity = jest.fn(async () => 'should-not-run');
      (NativeModules as Record<string, unknown>).StudyWithUsNative = {
        startLiveActivity,
        updateLiveActivity: jest.fn(async () => true),
        endLiveActivity: jest.fn(async () => true),
      };

      expect(await startPomodoroLiveActivity(LIVE_PAYLOAD)).toEqual({
        supported: false,
        activityId: null,
      });
      expect(await updatePomodoroLiveActivity('id', LIVE_PAYLOAD)).toBe(false);
      expect(await stopPomodoroLiveActivity('id')).toBe(false);
      expect(startLiveActivity).not.toHaveBeenCalled();
    });
  });

  describe('widget sync dual naming conventions (iOS & Android)', () => {
    it.each(['ios', 'android'] as const)(
      'prefers syncWidgetSnapshot over syncWidgetData on %s',
      async (platform) => {
        setPlatform(platform);
        const syncWidgetSnapshot = jest.fn(async () => true);
        const syncWidgetData = jest.fn(async () => true);
        (NativeModules as Record<string, unknown>).StudyWithUsNative = {
          syncWidgetSnapshot,
          syncWidgetData,
        };

        expect(await syncNativeWidgetSnapshot('{"v":1}')).toBe(true);
        expect(syncWidgetSnapshot).toHaveBeenCalledWith('{"v":1}');
        expect(syncWidgetData).not.toHaveBeenCalled();
      },
    );

    it.each(['ios', 'android'] as const)(
      'falls back to syncWidgetData on %s and handles reloadWidgets + errors',
      async (platform) => {
        setPlatform(platform);
        const syncWidgetData = jest.fn(async () => true);
        const reloadWidgets = jest.fn(async () => true);
        (NativeModules as Record<string, unknown>).StudyWithUsNative = {
          syncWidgetData,
          reloadWidgets,
        };

        expect(await syncNativeWidgetSnapshot('{"v":1,"s":7}')).toBe(true);
        expect(syncWidgetData).toHaveBeenCalledWith('{"v":1,"s":7}');
        expect(await reloadNativeWidgets()).toBe(true);
        expect(reloadWidgets).toHaveBeenCalledTimes(1);

        syncWidgetData.mockRejectedValueOnce(new Error('disk full'));
        reloadWidgets.mockRejectedValueOnce(new Error('widget error'));
        expect(await syncNativeWidgetSnapshot('{"v":1}')).toBe(false);
        expect(await reloadNativeWidgets()).toBe(false);

        syncWidgetData.mockResolvedValueOnce(false);
        expect(await syncNativeWidgetSnapshot('{"v":1}')).toBe(false);
      },
    );
  });

  describe('Android foreground timer error handling & platform guard', () => {
    it('invokes Android methods and catches exceptions gracefully', async () => {
      setPlatform('android');
      const start = jest.fn(async () => true);
      const update = jest.fn(async () => {
        throw new Error('service error');
      });
      const stop = jest.fn(async () => {
        throw new Error('stop error');
      });

      (NativeModules as Record<string, unknown>).StudyWithUsNative = {
        startAndroidForegroundTimer: start,
        updateAndroidForegroundTimer: update,
        stopAndroidForegroundTimer: stop,
      };

      expect(await startAndroidForegroundTimer(ANDROID_PAYLOAD)).toBe(true);
      expect(start).toHaveBeenCalledWith(ANDROID_PAYLOAD);
      expect(await updateAndroidForegroundTimer(ANDROID_PAYLOAD)).toBe(false);
      expect(await stopAndroidForegroundTimer()).toBe(false);
    });

    it('returns false on iOS for Android foreground timer methods', async () => {
      setPlatform('ios');
      const start = jest.fn(async () => true);
      (NativeModules as Record<string, unknown>).StudyWithUsNative = {
        startAndroidForegroundTimer: start,
        updateAndroidForegroundTimer: jest.fn(async () => true),
        stopAndroidForegroundTimer: jest.fn(async () => true),
      };

      expect(await startAndroidForegroundTimer(ANDROID_PAYLOAD)).toBe(false);
      expect(await updateAndroidForegroundTimer(ANDROID_PAYLOAD)).toBe(false);
      expect(await stopAndroidForegroundTimer()).toBe(false);
      expect(start).not.toHaveBeenCalled();
    });
  });
});

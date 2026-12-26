import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { AppState, type AppStateStatus } from 'react-native';
import * as Haptics from 'expo-haptics';
import { QueryClientContext } from '@tanstack/react-query';

import { AuthContext } from '@/context/AuthContext';
import { OfflineSyncContext } from '@/context/OfflineSyncContext';
import {
  cancelPomodoroEndNotification,
  completeCurrentFocusEarly,
  computeRemainingSeconds,
  createInitialPomodoroState,
  DEFAULT_POMODORO_CONFIG,
  getNextPhase,
  getPhaseDurationSeconds,
  getTodayFocusedMinutes,
  loadPomodoroConfig,
  loadPomodoroState,
  normalizePomodoroConfig,
  pausePomodoroState,
  POMODORO_PRESETS,
  reconcilePomodoroState,
  recordCompletedFocusSession,
  resetPomodoroState,
  resumePomodoroState,
  savePomodoroConfig,
  savePomodoroState,
  schedulePomodoroEndNotification,
  startPomodoroState,
  submitPomodoroCheckin,
  switchPomodoroPhase,
  syncPomodoroNativeActivity,
  type CompletedPomodoroSession,
  type PomodoroConfig,
  type PomodoroPhase,
  type PomodoroPresetId,
  type PomodoroState,
  type ReconcilePomodoroResult,
} from '@/services/pomodoroService';
import { markDailyGoalCompleted } from '@/services/studyReminderService';
import {
  syncWidgetSnapshot,
  type WidgetPomodoroSummary,
} from '@/services/widgetSyncService';

export interface PomodoroCheckinFeedback {
  status: 'published' | 'queued' | 'already_submitted' | 'error';
  message: string;
}

export interface PomodoroContextValue {
  config: PomodoroConfig;
  state: PomodoroState;
  remainingSeconds: number;
  progress: number;
  todayStudyMinutes: number;
  isSubmittingCheckin: boolean;
  checkinFeedback: PomodoroCheckinFeedback | null;
  start: () => void;
  pause: () => void;
  resume: () => void;
  reset: () => void;
  skipPhase: () => void;
  finishFocusNow: () => boolean;
  selectPhase: (phase: PomodoroPhase) => void;
  setSubject: (subject: string) => void;
  setCommunity: (communityId: string | null, communityName?: string | null) => void;
  updateConfig: (patch: Partial<PomodoroConfig>) => void;
  applyPreset: (presetId: Exclude<PomodoroPresetId, 'custom'>) => void;
  convertSessionToCheckin: () => Promise<void>;
  dismissCompletedSession: () => void;
}

const DEFAULT_STATE = createInitialPomodoroState(DEFAULT_POMODORO_CONFIG);

const NOOP_FALLBACK: PomodoroContextValue = {
  config: DEFAULT_POMODORO_CONFIG,
  state: DEFAULT_STATE,
  remainingSeconds: DEFAULT_STATE.remainingSeconds,
  progress: 0,
  todayStudyMinutes: 0,
  isSubmittingCheckin: false,
  checkinFeedback: null,
  start: () => undefined,
  pause: () => undefined,
  resume: () => undefined,
  reset: () => undefined,
  skipPhase: () => undefined,
  finishFocusNow: () => false,
  selectPhase: () => undefined,
  setSubject: () => undefined,
  setCommunity: () => undefined,
  updateConfig: () => undefined,
  applyPreset: () => undefined,
  convertSessionToCheckin: async () => undefined,
  dismissCompletedSession: () => undefined,
};

export const PomodoroContext = createContext<PomodoroContextValue | null>(null);

export interface PomodoroProviderProps {
  children: ReactNode;
}

function buildWidgetPomodoroSummary(
  state: PomodoroState,
  now = Date.now()
): WidgetPomodoroSummary | null {
  if (state.status === 'idle') {
    return null;
  }
  const subject = state.subject.trim();
  return {
    phase: state.phase,
    status: state.status,
    endAt: state.endAt !== null ? new Date(state.endAt).toISOString() : null,
    remainingSeconds: computeRemainingSeconds(state, now),
    subject: subject.length > 0 ? subject : null,
  };
}

function triggerImpactHaptic(enabled: boolean): void {
  if (!enabled) {
    return;
  }
  try {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined);
  } catch {
    // Ignore haptic failures in unsupported environments.
  }
}

function triggerSuccessHaptic(enabled: boolean): void {
  if (!enabled) {
    return;
  }
  try {
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(
      () => undefined
    );
  } catch {
    // Ignore haptic failures in unsupported environments.
  }
}

interface InitialHydration {
  config: PomodoroConfig;
  state: PomodoroState;
  todayStudyMinutes: number;
  initialCompletion: CompletedPomodoroSession | null;
}

function hydratePomodoro(): InitialHydration {
  const now = Date.now();
  const config = loadPomodoroConfig();
  const rawState = loadPomodoroState(config);
  const reconciled = reconcilePomodoroState(rawState, config, now);
  if (reconciled.justCompleted) {
    savePomodoroState(reconciled.state);
  }
  return {
    config,
    state: reconciled.state,
    todayStudyMinutes: getTodayFocusedMinutes(new Date(now)),
    initialCompletion: reconciled.justCompleted ? reconciled.completedSession : null,
  };
}

export function PomodoroProvider({ children }: PomodoroProviderProps) {
  const auth = useContext(AuthContext);
  const offlineSync = useContext(OfflineSyncContext);
  const queryClient = useContext(QueryClientContext);

  const initialRef = useRef<InitialHydration | null>(null);
  if (initialRef.current === null) {
    initialRef.current = hydratePomodoro();
  }

  const [config, setConfig] = useState<PomodoroConfig>(
    () => initialRef.current?.config ?? DEFAULT_POMODORO_CONFIG
  );
  const [state, setState] = useState<PomodoroState>(
    () => initialRef.current?.state ?? DEFAULT_STATE
  );
  const [remainingSeconds, setRemainingSeconds] = useState<number>(() =>
    computeRemainingSeconds(initialRef.current?.state ?? DEFAULT_STATE, Date.now())
  );
  const [todayStudyMinutes, setTodayStudyMinutes] = useState<number>(
    () => initialRef.current?.todayStudyMinutes ?? 0
  );
  const [isSubmittingCheckin, setIsSubmittingCheckin] = useState(false);
  const [checkinFeedback, setCheckinFeedback] =
    useState<PomodoroCheckinFeedback | null>(null);

  const configRef = useRef<PomodoroConfig>(config);
  const stateRef = useRef<PomodoroState>(state);
  const todayMinutesRef = useRef<number>(todayStudyMinutes);
  const mountedRef = useRef(true);
  const submittingRef = useRef(false);
  const appStateRef = useRef<AppStateStatus>(AppState.currentState);
  const authUserRef = useRef(auth?.user ?? null);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    configRef.current = config;
  }, [config]);

  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  useEffect(() => {
    todayMinutesRef.current = todayStudyMinutes;
  }, [todayStudyMinutes]);

  useEffect(() => {
    authUserRef.current = auth?.user ?? null;
  }, [auth?.user]);

  const syncWidgetSafely = useCallback(
    (
      targetState: PomodoroState,
      minutesToday: number,
      completedToday?: boolean
    ): void => {
      const user = authUserRef.current;
      const now = Date.now();
      try {
        void syncWidgetSnapshot({
          userName: user?.name ?? user?.username ?? 'Estudante',
          currentStreak: user?.currentStreak ?? 0,
          longestStreak: user?.longestStreak ?? 0,
          todayStudyMinutes: minutesToday,
          completedToday,
          activePomodoro: buildWidgetPomodoroSummary(targetState, now),
          now: new Date(now),
        }).catch(() => undefined);
      } catch {
        // Widget sync is best-effort.
      }
    },
    []
  );

  const commitState = useCallback((next: PomodoroState, now = Date.now()): void => {
    stateRef.current = next;
    savePomodoroState(next);
    if (mountedRef.current) {
      setState(next);
      setRemainingSeconds(computeRemainingSeconds(next, now));
    }
  }, []);

  const syncNativeAndStoreId = useCallback(
    async (targetState: PomodoroState): Promise<void> => {
      try {
        const nextActivityId = await syncPomodoroNativeActivity(targetState);
        const latest = stateRef.current;
        if (latest.updatedAt !== targetState.updatedAt) {
          return;
        }
        if (latest.nativeActivityId !== nextActivityId) {
          const updated: PomodoroState = {
            ...latest,
            nativeActivityId: nextActivityId,
          };
          stateRef.current = updated;
          savePomodoroState(updated);
          if (mountedRef.current) {
            setState(updated);
          }
        }
      } catch {
        // Native activity sync is best-effort.
      }
    },
    []
  );

  const scheduleNotificationAndStoreId = useCallback(
    async (targetState: PomodoroState): Promise<void> => {
      const scheduledId = await schedulePomodoroEndNotification(targetState);
      if (!scheduledId) {
        return;
      }
      const latest = stateRef.current;
      if (latest.status !== 'running' || latest.endAt !== targetState.endAt) {
        await cancelPomodoroEndNotification(scheduledId);
        return;
      }
      const updated: PomodoroState = {
        ...latest,
        scheduledNotificationId: scheduledId,
      };
      stateRef.current = updated;
      savePomodoroState(updated);
      if (mountedRef.current) {
        setState(updated);
      }
    },
    []
  );

  const handleCompletedTransition = useCallback(
    (result: ReconcilePomodoroResult, previousNotificationId: string | null): void => {
      const now = Date.now();
      const activeConfig = configRef.current;

      void cancelPomodoroEndNotification(previousNotificationId);
      triggerSuccessHaptic(activeConfig.hapticsEnabled);

      if (result.completedSession) {
        recordCompletedFocusSession(result.completedSession);
        const updatedMinutes = getTodayFocusedMinutes(new Date(now));
        todayMinutesRef.current = updatedMinutes;
        if (mountedRef.current) {
          setTodayStudyMinutes(updatedMinutes);
          setCheckinFeedback(null);
        }

        try {
          void markDailyGoalCompleted({
            currentStreak: authUserRef.current?.currentStreak ?? 0,
            now: new Date(now),
          }).catch(() => undefined);
        } catch {
          // Daily reminder update is best-effort.
        }

        if (activeConfig.autoStartBreak) {
          const nextPhase = getNextPhase(
            'focus',
            result.state.completedFocusCycles,
            activeConfig
          );
          const switched = switchPomodoroPhase(
            result.state,
            nextPhase,
            activeConfig,
            now
          );
          const autoStarted: PomodoroState = {
            ...startPomodoroState(switched, activeConfig, now),
            lastCompletedSession: result.completedSession,
          };
          commitState(autoStarted, now);
          void scheduleNotificationAndStoreId(autoStarted);
          void syncNativeAndStoreId(autoStarted);
          syncWidgetSafely(autoStarted, updatedMinutes, true);
          return;
        }

        commitState(result.state, now);
        void syncNativeAndStoreId(result.state);
        syncWidgetSafely(result.state, updatedMinutes, true);
        return;
      }

      commitState(result.state, now);
      void syncNativeAndStoreId(result.state);
      syncWidgetSafely(result.state, todayMinutesRef.current);
    },
    [
      commitState,
      scheduleNotificationAndStoreId,
      syncNativeAndStoreId,
      syncWidgetSafely,
    ]
  );

  // Process any session that finished while the app was closed/terminated.
  useEffect(() => {
    const initial = initialRef.current;
    if (!initial?.initialCompletion) {
      return;
    }
    recordCompletedFocusSession(initial.initialCompletion);
    const updatedMinutes = getTodayFocusedMinutes();
    todayMinutesRef.current = updatedMinutes;
    setTodayStudyMinutes(updatedMinutes);
    try {
      void markDailyGoalCompleted({
        currentStreak: authUserRef.current?.currentStreak ?? 0,
      }).catch(() => undefined);
    } catch {
      // Best-effort.
    }
    syncWidgetSafely(initial.state, updatedMinutes, true);
    void syncNativeAndStoreId(initial.state);
  }, [syncNativeAndStoreId, syncWidgetSafely]);

  const reconcileNow = useCallback((): void => {
    const latest = stateRef.current;
    if (latest.status !== 'running') {
      return;
    }
    const now = Date.now();
    const result = reconcilePomodoroState(latest, configRef.current, now);
    if (result.justCompleted) {
      handleCompletedTransition(result, latest.scheduledNotificationId);
      return;
    }
    const nextRemaining = computeRemainingSeconds(result.state, now);
    if (result.state !== latest) {
      stateRef.current = result.state;
      if (mountedRef.current) {
        setState(result.state);
      }
    }
    if (mountedRef.current) {
      setRemainingSeconds(nextRemaining);
    }
  }, [handleCompletedTransition]);

  // Wall-clock 1s ticker while running (never decrements blindly).
  useEffect(() => {
    if (state.status !== 'running') {
      return;
    }
    reconcileNow();
    const intervalId = setInterval(() => {
      reconcileNow();
    }, 1000);
    return () => {
      clearInterval(intervalId);
    };
  }, [reconcileNow, state.status, state.endAt]);

  // Reconcile immediately when returning to the foreground.
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (nextState) => {
      const prevState = appStateRef.current;
      appStateRef.current = nextState;
      const cameToForeground =
        (prevState === 'background' || prevState === 'inactive') &&
        nextState === 'active';
      if (cameToForeground) {
        const updatedMinutes = getTodayFocusedMinutes();
        todayMinutesRef.current = updatedMinutes;
        if (mountedRef.current) {
          setTodayStudyMinutes(updatedMinutes);
        }
        reconcileNow();
      }
    });
    return () => {
      subscription.remove();
    };
  }, [reconcileNow]);

  const start = useCallback((): void => {
    const now = Date.now();
    const prev = stateRef.current;
    const activeConfig = configRef.current;
    void cancelPomodoroEndNotification(prev.scheduledNotificationId);
    const cleared: PomodoroState =
      prev.phase === 'focus' ? { ...prev, lastCompletedSession: null } : prev;
    const next = startPomodoroState(cleared, activeConfig, now);
    if (mountedRef.current) {
      setCheckinFeedback(null);
    }
    commitState(next, now);
    triggerImpactHaptic(activeConfig.hapticsEnabled);
    void scheduleNotificationAndStoreId(next);
    void syncNativeAndStoreId(next);
    syncWidgetSafely(next, todayMinutesRef.current);
  }, [
    commitState,
    scheduleNotificationAndStoreId,
    syncNativeAndStoreId,
    syncWidgetSafely,
  ]);

  const pause = useCallback((): void => {
    const now = Date.now();
    const prev = stateRef.current;
    if (prev.status !== 'running') {
      return;
    }
    void cancelPomodoroEndNotification(prev.scheduledNotificationId);
    const next = pausePomodoroState(prev, now);
    commitState(next, now);
    triggerImpactHaptic(configRef.current.hapticsEnabled);
    void syncNativeAndStoreId(next);
    syncWidgetSafely(next, todayMinutesRef.current);
  }, [commitState, syncNativeAndStoreId, syncWidgetSafely]);

  const resume = useCallback((): void => {
    const now = Date.now();
    const prev = stateRef.current;
    if (prev.status !== 'paused') {
      return;
    }
    const next = resumePomodoroState(prev, now);
    if (next === prev) {
      return;
    }
    commitState(next, now);
    triggerImpactHaptic(configRef.current.hapticsEnabled);
    void scheduleNotificationAndStoreId(next);
    void syncNativeAndStoreId(next);
    syncWidgetSafely(next, todayMinutesRef.current);
  }, [
    commitState,
    scheduleNotificationAndStoreId,
    syncNativeAndStoreId,
    syncWidgetSafely,
  ]);

  const reset = useCallback((): void => {
    const now = Date.now();
    const prev = stateRef.current;
    void cancelPomodoroEndNotification(prev.scheduledNotificationId);
    const next = resetPomodoroState(prev, configRef.current, now);
    commitState(next, now);
    void syncNativeAndStoreId(next);
    syncWidgetSafely(next, todayMinutesRef.current);
  }, [commitState, syncNativeAndStoreId, syncWidgetSafely]);

  const selectPhase = useCallback(
    (phase: PomodoroPhase): void => {
      const now = Date.now();
      const prev = stateRef.current;
      void cancelPomodoroEndNotification(prev.scheduledNotificationId);
      const next = switchPomodoroPhase(prev, phase, configRef.current, now);
      commitState(next, now);
      void syncNativeAndStoreId(next);
      syncWidgetSafely(next, todayMinutesRef.current);
    },
    [commitState, syncNativeAndStoreId, syncWidgetSafely]
  );

  const skipPhase = useCallback((): void => {
    const prev = stateRef.current;
    const nextPhase = getNextPhase(
      prev.phase,
      prev.completedFocusCycles,
      configRef.current
    );
    selectPhase(nextPhase);
  }, [selectPhase]);

  const finishFocusNow = useCallback((): boolean => {
    const prev = stateRef.current;
    const result = completeCurrentFocusEarly(prev, configRef.current, Date.now());
    if (!result.justCompleted) {
      return false;
    }
    handleCompletedTransition(result, prev.scheduledNotificationId);
    return true;
  }, [handleCompletedTransition]);

  const setSubject = useCallback(
    (subject: string): void => {
      const now = Date.now();
      const next: PomodoroState = {
        ...stateRef.current,
        subject,
        updatedAt: now,
      };
      commitState(next, now);
    },
    [commitState]
  );

  const setCommunity = useCallback(
    (communityId: string | null, communityName: string | null = null): void => {
      const now = Date.now();
      const next: PomodoroState = {
        ...stateRef.current,
        communityId,
        communityName: communityId ? communityName : null,
        updatedAt: now,
      };
      commitState(next, now);
    },
    [commitState]
  );

  const updateConfig = useCallback(
    (patch: Partial<PomodoroConfig>): void => {
      const merged = normalizePomodoroConfig({
        ...configRef.current,
        ...patch,
      });
      configRef.current = merged;
      savePomodoroConfig(merged);
      if (mountedRef.current) {
        setConfig(merged);
      }

      const prevState = stateRef.current;
      if (prevState.status === 'idle') {
        const now = Date.now();
        const nextDuration = getPhaseDurationSeconds(prevState.phase, merged);
        const updatedState: PomodoroState = {
          ...prevState,
          durationSeconds: nextDuration,
          remainingSeconds: nextDuration,
          updatedAt: now,
        };
        commitState(updatedState, now);
      }
    },
    [commitState]
  );

  const applyPreset = useCallback(
    (presetId: Exclude<PomodoroPresetId, 'custom'>): void => {
      const preset = POMODORO_PRESETS.find((item) => item.id === presetId);
      if (!preset) {
        return;
      }
      updateConfig(preset.config);
    },
    [updateConfig]
  );

  const convertSessionToCheckin = useCallback(async (): Promise<void> => {
    const session = stateRef.current.lastCompletedSession;
    if (!session || submittingRef.current) {
      return;
    }

    const user = authUserRef.current;
    if (!user) {
      if (mountedRef.current) {
        setCheckinFeedback({
          status: 'error',
          message: 'Faça login para registrar seu check-in.',
        });
      }
      return;
    }

    submittingRef.current = true;
    if (mountedRef.current) {
      setIsSubmittingCheckin(true);
      setCheckinFeedback(null);
    }

    try {
      const result = await submitPomodoroCheckin(session, {
        isOnline: offlineSync?.isOnline ?? true,
        enqueueCheckinFn: offlineSync?.enqueueCheckin,
        author: {
          id: user.id,
          username: user.username,
          name: user.name,
          avatarUrl: user.avatarUrl ?? null,
          level: user.level,
          title: user.activeTitle,
          avatarBorder: user.activeAvatarBorder,
        },
      });

      const now = Date.now();

      if (result.status === 'published') {
        const latest = stateRef.current;
        if (latest.lastCompletedSession?.id === session.id) {
          const updated: PomodoroState = {
            ...latest,
            lastCompletedSession: {
              ...latest.lastCompletedSession,
              checkinPublished: true,
            },
            updatedAt: now,
          };
          commitState(updated, now);
        }
        if (mountedRef.current) {
          setCheckinFeedback({
            status: 'published',
            message: 'Check-in publicado com sucesso!',
          });
        }
        if (queryClient) {
          void queryClient.invalidateQueries({ queryKey: ['feed'] });
        }
        if (typeof auth?.refreshUser === 'function') {
          void auth.refreshUser().catch(() => undefined);
        }
        try {
          void markDailyGoalCompleted({
            currentStreak: user.currentStreak ?? 0,
            now: new Date(now),
          }).catch(() => undefined);
        } catch {
          // Best-effort.
        }
        syncWidgetSafely(stateRef.current, todayMinutesRef.current, true);
        return;
      }

      if (result.status === 'queued') {
        const latest = stateRef.current;
        if (latest.lastCompletedSession?.id === session.id) {
          const updated: PomodoroState = {
            ...latest,
            lastCompletedSession: {
              ...latest.lastCompletedSession,
              checkinQueuedOffline: true,
            },
            updatedAt: now,
          };
          commitState(updated, now);
        }
        if (mountedRef.current) {
          setCheckinFeedback({
            status: 'queued',
            message: 'Sem internet agora — check-in salvo na fila offline.',
          });
        }
        try {
          void markDailyGoalCompleted({
            currentStreak: user.currentStreak ?? 0,
            now: new Date(now),
          }).catch(() => undefined);
        } catch {
          // Best-effort.
        }
        syncWidgetSafely(stateRef.current, todayMinutesRef.current, true);
        return;
      }

      if (result.status === 'already_submitted') {
        if (mountedRef.current) {
          setCheckinFeedback({
            status: 'already_submitted',
            message: 'Esta sessão já foi enviada como check-in.',
          });
        }
        return;
      }

      if (mountedRef.current) {
        setCheckinFeedback({
          status: 'error',
          message:
            result.error ?? 'Não foi possível registrar seu check-in agora.',
        });
      }
    } finally {
      submittingRef.current = false;
      if (mountedRef.current) {
        setIsSubmittingCheckin(false);
      }
    }
  }, [auth, commitState, offlineSync, queryClient, syncWidgetSafely]);

  const dismissCompletedSession = useCallback((): void => {
    const now = Date.now();
    const next: PomodoroState = {
      ...stateRef.current,
      lastCompletedSession: null,
      updatedAt: now,
    };
    if (mountedRef.current) {
      setCheckinFeedback(null);
    }
    commitState(next, now);
  }, [commitState]);

  const progress = useMemo(() => {
    if (state.durationSeconds <= 0 || state.status === 'idle') {
      return 0;
    }
    if (state.status === 'completed') {
      return 1;
    }
    const ratio = (state.durationSeconds - remainingSeconds) / state.durationSeconds;
    return Math.min(1, Math.max(0, ratio));
  }, [remainingSeconds, state.durationSeconds, state.status]);

  const value = useMemo<PomodoroContextValue>(
    () => ({
      config,
      state,
      remainingSeconds,
      progress,
      todayStudyMinutes,
      isSubmittingCheckin,
      checkinFeedback,
      start,
      pause,
      resume,
      reset,
      skipPhase,
      finishFocusNow,
      selectPhase,
      setSubject,
      setCommunity,
      updateConfig,
      applyPreset,
      convertSessionToCheckin,
      dismissCompletedSession,
    }),
    [
      applyPreset,
      checkinFeedback,
      config,
      convertSessionToCheckin,
      dismissCompletedSession,
      finishFocusNow,
      isSubmittingCheckin,
      pause,
      progress,
      remainingSeconds,
      reset,
      resume,
      selectPhase,
      setCommunity,
      setSubject,
      skipPhase,
      start,
      state,
      todayStudyMinutes,
      updateConfig,
    ]
  );

  return (
    <PomodoroContext.Provider value={value}>{children}</PomodoroContext.Provider>
  );
}

export function usePomodoro(): PomodoroContextValue {
  const context = useContext(PomodoroContext);
  return context ?? NOOP_FALLBACK;
}

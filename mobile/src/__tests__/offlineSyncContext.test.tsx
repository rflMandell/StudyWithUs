import React from 'react';
import { AppState, type AppStateStatus } from 'react-native';
import NetInfo from '@react-native-community/netinfo';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, fireEvent, render, waitFor } from '@testing-library/react-native';
import type { Checkin, User } from '@studywithus/shared/types';

import { OfflineQueueBanner } from '@/components/social/OfflineQueueBanner';
import { AuthContext, type AuthContextValue } from '@/context/AuthContext';
import { OfflineSyncProvider, useOfflineSync } from '@/context/OfflineSyncContext';
import { OfflineQueueManager } from '@/services/offlineQueue';
import { createMemoryKeyValueStore } from '@/storage/localStorage';
import { ThemeProvider } from '@/theme';

const mockedNetInfo = NetInfo as unknown as {
  __setMockNetInfoState: (partial: Record<string, unknown>) => void;
};

const AUTHOR = {
  id: 'user-1',
  username: 'ana.silva',
  name: 'Ana Silva',
  avatarUrl: null,
  level: 2,
};

function makeCheckin(id = 'checkin-srv-1'): Checkin {
  return {
    id,
    userId: 'user-1',
    communityId: 'comm-1',
    caption: 'Estudo de Cálculo',
    countsAsCheckin: true,
    createdAt: '2026-12-26T12:00:00.000Z',
    updatedAt: '2026-12-26T12:00:00.000Z',
  };
}

function makeAuthValue(refreshUser: jest.Mock<Promise<User>, []>): AuthContextValue {
  return {
    user: {
      id: 'user-1',
      username: 'ana.silva',
      name: 'Ana Silva',
      email: 'ana@studywithus.app',
      isPrivate: false,
      globalRole: 'USER',
      status: 'ACTIVE',
      lifetimePoints: 100,
      currentStreak: 3,
      longestStreak: 5,
      createdAt: '2026-01-01T00:00:00.000Z',
    },
    status: 'authenticated',
    isLoading: false,
    isAuthenticated: true,
    needsOnboarding: false,
    pendingDeepLink: null,
    login: jest.fn(),
    register: jest.fn(),
    loginWithOAuth: jest.fn(),
    logout: jest.fn(),
    refreshUser,
    updateProfile: jest.fn(),
    completeOnboarding: jest.fn(),
    skipOnboarding: jest.fn(),
    setPendingDeepLink: jest.fn(),
    consumePendingDeepLink: jest.fn(() => null),
  };
}

describe('OfflineSyncContext & OfflineQueueBanner', () => {
  let appStateListener: ((state: AppStateStatus) => void) | null = null;
  let originalAppState: AppStateStatus;

  beforeEach(() => {
    jest.clearAllMocks();
    appStateListener = null;
    originalAppState = AppState.currentState;
    Object.defineProperty(AppState, 'currentState', {
      configurable: true,
      value: 'active',
    });
    jest.spyOn(AppState, 'addEventListener').mockImplementation((_event, listener) => {
      appStateListener = listener;
      return { remove: jest.fn() } as never;
    });
    mockedNetInfo.__setMockNetInfoState({
      isConnected: true,
      isInternetReachable: true,
      type: 'wifi',
    });
  });

  afterEach(() => {
    cleanup();
    jest.useRealTimers();
    Object.defineProperty(AppState, 'currentState', {
      configurable: true,
      value: originalAppState,
    });
    mockedNetInfo.__setMockNetInfoState({
      isConnected: true,
      isInternetReachable: true,
      type: 'wifi',
    });
    jest.restoreAllMocks();
  });

  function setupHarness(options?: {
    createCheckin?: jest.Mock;
    maxAttempts?: number;
    baseRetryDelayMs?: number;
    autoCleanPublishedMs?: number | null;
    now?: () => number;
  }) {
    const store = createMemoryKeyValueStore();
    const createCheckin = options?.createCheckin ?? jest.fn(async () => makeCheckin());
    const refreshUser = jest.fn<Promise<User>, []>(async () => ({
      id: 'user-1',
      username: 'ana.silva',
      name: 'Ana Silva',
      email: 'ana@studywithus.app',
      isPrivate: false,
      globalRole: 'USER',
      status: 'ACTIVE',
      lifetimePoints: 110,
      currentStreak: 4,
      longestStreak: 5,
      createdAt: '2026-01-01T00:00:00.000Z',
    }));
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const invalidateSpy = jest.spyOn(queryClient, 'invalidateQueries');

    const manager = new OfflineQueueManager({
      storage: store,
      maxAttempts: options?.maxAttempts ?? 3,
      baseRetryDelayMs: options?.baseRetryDelayMs ?? 1000,
      maxRetryDelayMs: 10_000,
      autoCleanPublishedMs: options?.autoCleanPublishedMs ?? null,
      now: options?.now ?? Date.now,
      executors: {
        createCheckin,
        uploadCheckinMedia: jest.fn(),
        createComment: jest.fn(),
        togglePostLike: jest.fn(),
        toggleCommentLike: jest.fn(),
        removeLocalMedia: jest.fn(async () => undefined),
      },
    });

    let latestContext!: ReturnType<typeof useOfflineSync>;
    function Probe() {
      latestContext = useOfflineSync();
      return null;
    }

    const utils = render(
      <QueryClientProvider client={queryClient}>
        <ThemeProvider>
          <AuthContext.Provider value={makeAuthValue(refreshUser)}>
            <OfflineSyncProvider manager={manager}>
              <Probe />
              <OfflineQueueBanner />
            </OfflineSyncProvider>
          </AuthContext.Provider>
        </ThemeProvider>
      </QueryClientProvider>,
    );

    return {
      ...utils,
      manager,
      createCheckin,
      refreshUser,
      invalidateSpy,
      getContext: () => latestContext,
    };
  }

  it('enqueues offline, auto-flushes on NetInfo offline->online, invalidates queries, and refreshes user', async () => {
    mockedNetInfo.__setMockNetInfoState({
      isConnected: false,
      isInternetReachable: false,
      type: 'none',
    });

    const harness = setupHarness();

    await waitFor(() => {
      expect(harness.getContext().isOnline).toBe(false);
    });

    act(() => {
      harness.getContext().enqueueCheckin({
        payload: {
          caption: 'Estudei Álgebra offline',
          communityId: 'comm-1',
          countsAsCheckin: true,
        },
        author: AUTHOR,
      });
    });

    expect(harness.getContext().pendingCount).toBe(1);
    expect(harness.createCheckin).not.toHaveBeenCalled();
    expect(harness.getByTestId('offline-queue-banner')).toBeTruthy();

    // Transition offline -> online triggers auto-flush.
    act(() => {
      mockedNetInfo.__setMockNetInfoState({
        isConnected: true,
        isInternetReachable: true,
        type: 'wifi',
      });
    });

    await waitFor(() => {
      expect(harness.createCheckin).toHaveBeenCalledTimes(1);
      expect(harness.getContext().publishedCount).toBe(1);
    });

    expect(harness.invalidateSpy).toHaveBeenCalledWith({ queryKey: ['feed'] });
    expect(harness.invalidateSpy).toHaveBeenCalledWith({ queryKey: ['post', 'checkin-srv-1'] });
    expect(harness.refreshUser).toHaveBeenCalledTimes(1);

    // Clear published via banner button.
    fireEvent.press(harness.getByTestId('offline-clear-published'));
    await waitFor(() => {
      expect(harness.getContext().actions).toHaveLength(0);
      expect(harness.queryByTestId('offline-queue-banner')).toBeNull();
    });
  });

  it('auto-flushes pending actions when AppState returns to active while online', async () => {
    const harness = setupHarness();

    await waitFor(() => {
      expect(harness.getContext().isOnline).toBe(true);
    });

    // Enqueue action while online without manually calling syncNow.
    act(() => {
      harness.getContext().enqueueCheckin({
        payload: {
          caption: 'Check-in pendente',
          countsAsCheckin: false,
        },
        author: AUTHOR,
      });
    });

    // Move app to background then back to active.
    act(() => {
      appStateListener?.('background');
    });
    expect(harness.createCheckin).not.toHaveBeenCalled();

    act(() => {
      appStateListener?.('active');
    });

    await waitFor(() => {
      expect(harness.createCheckin).toHaveBeenCalledTimes(1);
      expect(harness.getContext().publishedCount).toBe(1);
    });
    // countsAsCheckin is false -> refreshUser should not be called.
    expect(harness.refreshUser).not.toHaveBeenCalled();
  });

  it('retries transient failure with exponential backoff timer and supports offline-sync-now button', async () => {
    jest.useFakeTimers();
    let currentTime = 1_700_000_000_000;
    const createCheckin = jest
      .fn()
      .mockRejectedValueOnce({ response: { status: 503, data: { message: 'Indisponível' } } })
      .mockResolvedValueOnce(makeCheckin('checkin-retry-ok'));

    const harness = setupHarness({
      createCheckin,
      maxAttempts: 3,
      baseRetryDelayMs: 1000,
      now: () => currentTime,
    });

    await act(async () => {
      await Promise.resolve();
    });

    act(() => {
      harness.getContext().enqueueCheckin({
        payload: { caption: 'Retry check-in', countsAsCheckin: true },
        author: AUTHOR,
      });
    });

    // Trigger sync button on banner (offline-sync-now).
    fireEvent.press(harness.getByTestId('offline-sync-now'));

    await waitFor(() => {
      expect(createCheckin).toHaveBeenCalledTimes(1);
    });
    expect(harness.getContext().actions[0]?.status).toBe('pending');
    expect(harness.getContext().actions[0]?.attempts).toBe(1);

    // Advance past exponential backoff delay (1000ms).
    await act(async () => {
      currentTime += 1500;
      jest.advanceTimersByTime(1100);
      await Promise.resolve();
    });

    await waitFor(() => {
      expect(createCheckin).toHaveBeenCalledTimes(2);
      expect(harness.getContext().actions[0]?.status).toBe('published');
    });
  });

  it('supports retry and remove buttons on failed items in OfflineQueueBanner', async () => {
    const createCheckin = jest
      .fn()
      .mockRejectedValueOnce({ response: { status: 422, data: { message: 'Legenda inválida' } } })
      .mockResolvedValueOnce(makeCheckin('checkin-after-manual-retry'));

    const harness = setupHarness({ createCheckin });

    await waitFor(() => expect(harness.getContext().isOnline).toBe(true));

    let actionId = '';
    act(() => {
      const created = harness.getContext().enqueueCheckin({
        payload: { caption: 'Falha permanente', countsAsCheckin: true },
        author: AUTHOR,
      });
      actionId = created!.id;
    });

    await act(async () => {
      await harness.getContext().syncNow(true);
    });

    await waitFor(() => {
      expect(harness.getByTestId(`offline-retry-${actionId}`)).toBeTruthy();
      expect(harness.getByTestId(`offline-remove-${actionId}`)).toBeTruthy();
    });

    // Test manual retry button.
    fireEvent.press(harness.getByTestId(`offline-retry-${actionId}`));

    await waitFor(() => {
      expect(createCheckin).toHaveBeenCalledTimes(2);
      expect(harness.getContext().publishedCount).toBe(1);
    });

    // Create another permanently failed item and discard it via offline-remove-*.
    createCheckin.mockRejectedValueOnce({
      response: { status: 400, data: { message: 'Erro 400' } },
    });

    let removeActionId = '';
    act(() => {
      const created = harness.getContext().enqueueCheckin({
        payload: { caption: 'Para descartar', countsAsCheckin: true },
        author: AUTHOR,
      });
      removeActionId = created!.id;
    });

    await act(async () => {
      await harness.getContext().syncNow(true);
    });

    await waitFor(() => {
      expect(harness.getByTestId(`offline-remove-${removeActionId}`)).toBeTruthy();
    });

    fireEvent.press(harness.getByTestId(`offline-remove-${removeActionId}`));

    await waitFor(() => {
      expect(
        harness.getContext().actions.find((action) => action.id === removeActionId),
      ).toBeUndefined();
    });
  });
});

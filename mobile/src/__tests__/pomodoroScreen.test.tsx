import React from 'react';
import { fireEvent, render, waitFor } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import type { Checkin, Community, User } from '@studywithus/shared/types';

import { AuthContext, type AuthContextValue } from '@/context/AuthContext';
import {
  OfflineSyncContext,
  type OfflineSyncContextValue,
} from '@/context/OfflineSyncContext';
import { PomodoroProvider } from '@/context/PomodoroContext';
import { createCheckin } from '@/services/checkinService';
import { getMyCommunities } from '@/services/feedService';
import {
  DEFAULT_POMODORO_CONFIG,
  POMODORO_STATE_KEY,
  createInitialPomodoroState,
} from '@/services/pomodoroService';
import { appStorage } from '@/storage/localStorage';
import { ThemeProvider } from '@/theme';

import PomodoroScreen from '../../app/pomodoro';

jest.mock('@/services/feedService', () => ({
  getMyCommunities: jest.fn(),
}));

jest.mock('@/services/checkinService', () => ({
  createCheckin: jest.fn(),
}));

const mockedGetMyCommunities = jest.mocked(getMyCommunities);
const mockedCreateCheckin = jest.mocked(createCheckin);

const MOCK_USER: User = {
  id: 'user-1',
  username: 'ana.silva',
  name: 'Ana Silva',
  email: 'ana@studywithus.app',
  isPrivate: false,
  globalRole: 'USER',
  status: 'ACTIVE',
  lifetimePoints: 500,
  currentStreak: 5,
  longestStreak: 12,
  createdAt: '2025-01-01T00:00:00.000Z',
};

const MOCK_COMMUNITIES: Community[] = [
  {
    id: 'comm-1',
    name: 'Engenharia',
    visibility: 'PUBLIC',
    ownerId: 'owner-1',
    rankingType: 'WEEKLY',
    timezone: 'America/Sao_Paulo',
    membersCount: 42,
    createdAt: '2025-01-01T00:00:00.000Z',
  },
  {
    id: 'comm-2',
    name: 'Medicina',
    visibility: 'PUBLIC',
    ownerId: 'owner-2',
    rankingType: 'WEEKLY',
    timezone: 'America/Sao_Paulo',
    membersCount: 18,
    createdAt: '2025-01-01T00:00:00.000Z',
  },
];

const MOCK_CHECKIN: Checkin = {
  id: 'checkin-created-1',
  userId: MOCK_USER.id,
  communityId: 'comm-1',
  caption: 'Concluí 25 min de foco em Cálculo II com o Pomodoro do StudyWithUs.',
  countsAsCheckin: true,
  createdAt: '2026-12-26T12:00:00.000Z',
  updatedAt: '2026-12-26T12:00:00.000Z',
};

function createAuthValue(): AuthContextValue {
  return {
    user: MOCK_USER,
    status: 'authenticated',
    isLoading: false,
    isAuthenticated: true,
    needsOnboarding: false,
    pendingDeepLink: null,
    login: jest.fn(),
    register: jest.fn(),
    loginWithOAuth: jest.fn(),
    logout: jest.fn(async () => undefined),
    refreshUser: jest.fn(async () => MOCK_USER),
    updateProfile: jest.fn(),
    completeOnboarding: jest.fn(),
    skipOnboarding: jest.fn(),
    setPendingDeepLink: jest.fn(),
    consumePendingDeepLink: jest.fn(() => null),
  };
}

function createOfflineSyncValue(
  overrides: Partial<OfflineSyncContextValue> = {},
): OfflineSyncContextValue {
  return {
    isOnline: true,
    isSyncing: false,
    actions: [],
    pendingCount: 0,
    failedCount: 0,
    publishedCount: 0,
    enqueueCheckin: jest.fn(() => null),
    enqueueComment: jest.fn(() => null),
    enqueuePostLike: jest.fn(() => null),
    enqueueCommentLike: jest.fn(() => null),
    syncNow: jest.fn(async () => undefined),
    retryAction: jest.fn(async () => undefined),
    removeAction: jest.fn(),
    clearPublished: jest.fn(),
    saveDraft: jest.fn(() => null),
    loadDraft: jest.fn(() => null),
    clearDraft: jest.fn(),
    ...overrides,
  };
}

function renderPomodoroScreen(
  offlineOverrides: Partial<OfflineSyncContextValue> = {},
) {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });

  const authValue = createAuthValue();
  const offlineValue = createOfflineSyncValue(offlineOverrides);

  const utils = render(
    <QueryClientProvider client={queryClient}>
      <SafeAreaProvider>
        <ThemeProvider>
          <AuthContext.Provider value={authValue}>
            <OfflineSyncContext.Provider value={offlineValue}>
              <PomodoroProvider>
                <PomodoroScreen />
              </PomodoroProvider>
            </OfflineSyncContext.Provider>
          </AuthContext.Provider>
        </ThemeProvider>
      </SafeAreaProvider>
    </QueryClientProvider>,
  );

  return { ...utils, queryClient, authValue, offlineValue };
}

describe('PomodoroScreen', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    appStorage.clearAll();
    mockedGetMyCommunities.mockResolvedValue({
      content: MOCK_COMMUNITIES,
      page: 0,
      size: 50,
      totalElements: MOCK_COMMUNITIES.length,
      totalPages: 1,
      hasNext: false,
    });
    mockedCreateCheckin.mockResolvedValue(MOCK_CHECKIN);
  });

  it('displays initial countdown, switches phases, and cycles start -> pause -> resume -> reset', async () => {
    const { getByTestId, getByText } = renderPomodoroScreen();

    expect(getByTestId('pomodoro-countdown').props.children).toBe('25:00');
    expect(getByText('Iniciar')).toBeTruthy();

    fireEvent.press(getByTestId('pomodoro-phase-shortBreak'));
    expect(getByTestId('pomodoro-countdown').props.children).toBe('05:00');

    fireEvent.press(getByTestId('pomodoro-phase-focus'));
    expect(getByTestId('pomodoro-countdown').props.children).toBe('25:00');

    const primaryAction = getByTestId('pomodoro-primary-action');

    fireEvent.press(primaryAction);
    await waitFor(() => {
      expect(getByText('Pausar')).toBeTruthy();
    });

    fireEvent.press(primaryAction);
    await waitFor(() => {
      expect(getByText('Retomar')).toBeTruthy();
    });

    fireEvent.press(primaryAction);
    await waitFor(() => {
      expect(getByText('Pausar')).toBeTruthy();
    });

    fireEvent.press(getByTestId('pomodoro-reset-button'));
    await waitFor(() => {
      expect(getByText('Iniciar')).toBeTruthy();
      expect(getByTestId('pomodoro-countdown').props.children).toBe('25:00');
    });
  });

  it('allows setting subject and selecting a community chip', async () => {
    const { getByTestId, getByText, findByText } = renderPomodoroScreen();

    fireEvent.changeText(getByTestId('pomodoro-subject-input'), 'Cálculo II');
    expect(getByTestId('pomodoro-subject-input').props.value).toBe('Cálculo II');

    const communityChip = await findByText('Engenharia');
    fireEvent.press(communityChip);

    await waitFor(() => {
      expect(getByText('Cálculo II · Engenharia')).toBeTruthy();
    });
  });

  it('opens PomodoroConfigModal, applies Intenso 50/10 preset, saves, and updates countdown to 50:00', async () => {
    const { getByTestId } = renderPomodoroScreen();

    expect(getByTestId('pomodoro-countdown').props.children).toBe('25:00');

    fireEvent.press(getByTestId('pomodoro-open-config'));
    await waitFor(() => {
      expect(getByTestId('pomodoro-preset-deep')).toBeTruthy();
    });

    fireEvent.press(getByTestId('pomodoro-preset-deep'));
    fireEvent.press(getByTestId('pomodoro-config-save'));

    await waitFor(() => {
      expect(getByTestId('pomodoro-countdown').props.children).toBe('50:00');
    });
  });

  it('renders PomodoroCompletionCard for an expired session and submits a 1-tap check-in preventing duplicates', async () => {
    const now = Date.now();
    const startedAt = now - 30 * 60 * 1000;
    const endAt = startedAt + 25 * 60 * 1000;
    const expectedKey = `pomodoro-${startedAt}-25`;

    const seededState = {
      ...createInitialPomodoroState(DEFAULT_POMODORO_CONFIG, startedAt),
      phase: 'focus' as const,
      status: 'running' as const,
      startedAt,
      endAt,
      durationSeconds: 25 * 60,
      remainingSeconds: 60,
      subject: 'Cálculo II',
      communityId: 'comm-1',
      communityName: 'Engenharia',
      updatedAt: startedAt,
    };
    appStorage.set(POMODORO_STATE_KEY, JSON.stringify(seededState));

    const { getByTestId, findByText } = renderPomodoroScreen();

    expect(await findByText('Sessão concluída!')).toBeTruthy();

    const oneTapButton = getByTestId('pomodoro-one-tap-checkin');
    fireEvent.press(oneTapButton);

    await waitFor(() => {
      expect(mockedCreateCheckin).toHaveBeenCalledTimes(1);
    });

    expect(mockedCreateCheckin).toHaveBeenCalledWith(
      expect.objectContaining({
        subject: 'Cálculo II',
        durationMinutes: 25,
        communityId: 'comm-1',
        countsAsCheckin: true,
        tags: ['pomodoro'],
      }),
      expectedKey,
    );

    expect(await findByText('Check-in publicado!')).toBeTruthy();
    expect(await findByText('Check-in publicado com sucesso!')).toBeTruthy();

    // Pressing again should not trigger a duplicate submission.
    fireEvent.press(getByTestId('pomodoro-one-tap-checkin'));
    expect(mockedCreateCheckin).toHaveBeenCalledTimes(1);
  });
});

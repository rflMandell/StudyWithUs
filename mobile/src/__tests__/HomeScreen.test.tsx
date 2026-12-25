import React from 'react';
import { Text as RNText } from 'react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, waitFor } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import type { User } from '@studywithus/shared/types';
import { formatPoints, formatStreak, formatXp } from '@studywithus/shared/utils';

import { AuthContext, type AuthContextValue } from '@/context/AuthContext';
import { getFeedPage, getMyCommunities } from '@/services/feedService';
import { ThemeProvider, useTheme, type ThemeMode } from '@/theme';

import HomeScreen from '../../app/(tabs)/index';

jest.mock('@/services/feedService', () => ({
  getFeedPage: jest.fn(),
  getMyCommunities: jest.fn(),
}));

jest.mock('@/services/realtimeService', () => ({
  realtimeService: {
    subscribe: jest.fn(() => jest.fn()),
    connect: jest.fn(),
    disconnect: jest.fn(),
    getState: jest.fn(() => 'connected'),
  },
}));

jest.mock('@/hooks/useRealtimeSync', () => ({
  useRealtimeSync: jest.fn(),
}));

const mockedGetFeedPage = jest.mocked(getFeedPage);
const mockedGetMyCommunities = jest.mocked(getMyCommunities);
const mockedUseRouter = jest.mocked(useRouter);

const AUTHENTICATED_USER: User = {
  id: 'user-home-1',
  username: 'ana.silva',
  name: 'Ana Silva',
  email: 'ana@studywithus.app',
  course: 'Engenharia de Software',
  status: 'ACTIVE',
  lifetimePoints: 1450,
  currentStreak: 12,
  totalXp: 320,
  createdAt: '2025-01-01T00:00:00.000Z',
};

function createAuthValue(user: User | null = AUTHENTICATED_USER): AuthContextValue {
  return {
    user,
    status: user ? 'authenticated' : 'unauthenticated',
    isLoading: false,
    isAuthenticated: user !== null,
    needsOnboarding: false,
    pendingDeepLink: null,
    login: jest.fn(),
    register: jest.fn(),
    loginWithOAuth: jest.fn(),
    logout: jest.fn(),
    refreshUser: jest.fn(),
    updateProfile: jest.fn(),
    completeOnboarding: jest.fn(),
    skipOnboarding: jest.fn(),
    setPendingDeepLink: jest.fn(),
    consumePendingDeepLink: jest.fn(() => null),
  };
}

function ThemeModeProbe() {
  const { resolvedTheme } = useTheme();
  return <RNText testID="theme-probe">{`Tema: ${resolvedTheme}`}</RNText>;
}

function renderHome(initialMode: ThemeMode = 'light', user: User | null = AUTHENTICATED_USER) {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: 0 },
      mutations: { retry: false, gcTime: 0 },
    },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <SafeAreaProvider>
        <ThemeProvider initialMode={initialMode}>
          <AuthContext.Provider value={createAuthValue(user)}>
            <ThemeModeProbe />
            <HomeScreen />
          </AuthContext.Provider>
        </ThemeProvider>
      </SafeAreaProvider>
    </QueryClientProvider>,
  );
}

describe('HomeScreen', () => {
  const mockPush = jest.fn();

  beforeEach(() => {
    jest.clearAllMocks();
    mockedUseRouter.mockReturnValue({
      push: mockPush,
      replace: jest.fn(),
      back: jest.fn(),
      canGoBack: jest.fn(() => true),
      setParams: jest.fn(),
    } as unknown as ReturnType<typeof useRouter>);
    mockedGetFeedPage.mockResolvedValue({
      content: [],
      nextCursor: null,
      hasMore: false,
    });
    mockedGetMyCommunities.mockResolvedValue({
      content: [],
      page: 0,
      size: 50,
      totalElements: 0,
      totalPages: 0,
      hasNext: false,
    });
  });

  it('renders greeting with authenticated user name and formatted metrics from @studywithus/shared', async () => {
    const { getByText } = renderHome('light');

    await waitFor(() => {
      expect(getByText('Nenhuma atividade por aqui ainda')).toBeTruthy();
      expect(mockedGetMyCommunities).toHaveBeenCalled();
    });

    expect(getByText('StudyWithUs')).toBeTruthy();
    expect(getByText('Olá, Ana Silva')).toBeTruthy();
    expect(getByText('Engenharia de Software')).toBeTruthy();
    expect(getByText(formatStreak(12))).toBeTruthy();
    expect(getByText(formatPoints(1450))).toBeTruthy();
    expect(getByText(formatXp(320))).toBeTruthy();
  });

  it('toggles theme between light and dark when theme-toggle-button is pressed', async () => {
    const { getByTestId, getByText } = renderHome('light');

    await waitFor(() => {
      expect(getByText('Nenhuma atividade por aqui ainda')).toBeTruthy();
      expect(mockedGetMyCommunities).toHaveBeenCalled();
    });

    expect(getByTestId('theme-probe').props.children).toBe('Tema: light');

    fireEvent.press(getByTestId('theme-toggle-button'));
    expect(getByTestId('theme-probe').props.children).toBe('Tema: dark');

    fireEvent.press(getByTestId('theme-toggle-button'));
    expect(getByTestId('theme-probe').props.children).toBe('Tema: light');
  });
});

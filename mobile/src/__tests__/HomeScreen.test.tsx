import React from 'react';
import { Text as RNText } from 'react-native';
import { fireEvent, render } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import type { User } from '@studywithus/shared/types';
import { formatPoints, formatStreak, formatXp } from '@studywithus/shared/utils';

import { AuthContext, type AuthContextValue } from '@/context/AuthContext';
import { ThemeProvider, useTheme, type ThemeMode } from '@/theme';

import HomeScreen from '../../app/(tabs)/index';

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
  return render(
    <SafeAreaProvider>
      <ThemeProvider initialMode={initialMode}>
        <AuthContext.Provider value={createAuthValue(user)}>
          <ThemeModeProbe />
          <HomeScreen />
        </AuthContext.Provider>
      </ThemeProvider>
    </SafeAreaProvider>,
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
  });

  it('renders greeting with authenticated user name and formatted metrics from @studywithus/shared', () => {
    const { getByText } = renderHome('light');

    expect(getByText('StudyWithUs')).toBeTruthy();
    expect(getByText('Olá, Ana Silva')).toBeTruthy();
    expect(getByText('Engenharia de Software')).toBeTruthy();
    expect(getByText(formatStreak(12))).toBeTruthy();
    expect(getByText(formatPoints(1450))).toBeTruthy();
    expect(getByText(formatXp(320))).toBeTruthy();
  });

  it('toggles theme between light and dark when theme-toggle-button is pressed', () => {
    const { getByTestId } = renderHome('light');

    expect(getByTestId('theme-probe').props.children).toBe('Tema: light');

    fireEvent.press(getByTestId('theme-toggle-button'));
    expect(getByTestId('theme-probe').props.children).toBe('Tema: dark');

    fireEvent.press(getByTestId('theme-toggle-button'));
    expect(getByTestId('theme-probe').props.children).toBe('Tema: light');
  });

  it('navigates via quick navigation shortcuts', () => {
    const { getByTestId } = renderHome('light');

    fireEvent.press(getByTestId('home-shortcut-communities'));
    expect(mockPush).toHaveBeenCalledWith('/(tabs)/communities');

    fireEvent.press(getByTestId('home-shortcut-profile'));
    expect(mockPush).toHaveBeenCalledWith('/(tabs)/profile');

    fireEvent.press(getByTestId('home-shortcut-two-factor'));
    expect(mockPush).toHaveBeenCalledWith('/security/two-factor');

    fireEvent.press(getByTestId('home-shortcut-settings'));
    expect(mockPush).toHaveBeenCalledWith('/(tabs)/settings');

    expect(mockPush).toHaveBeenCalledTimes(4);
  });
});

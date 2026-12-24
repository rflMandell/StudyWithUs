import React from 'react';
import { fireEvent, render, waitFor } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import type { User } from '@studywithus/shared/types';

import { AuthContext, type AuthContextValue } from '@/context/AuthContext';
import { BiometricContext, type BiometricContextValue } from '@/context/BiometricContext';
import { ThemeProvider } from '@/theme';
import OnboardingScreen from '../../app/(auth)/onboarding';

const mockUser: User = {
  id: 'user-1',
  username: 'ana.silva',
  name: 'Ana Silva',
  email: 'ana@studywithus.com',
  status: 'ACTIVE',
  globalRole: 'USER',
  lifetimePoints: 0,
  createdAt: '2026-01-01T00:00:00.000Z',
};

function createMockAuth(overrides: Partial<AuthContextValue> = {}): AuthContextValue {
  return {
    user: mockUser,
    status: 'authenticated',
    isLoading: false,
    isAuthenticated: true,
    needsOnboarding: true,
    pendingDeepLink: null,
    login: jest.fn<Promise<User>, Parameters<AuthContextValue['login']>>().mockResolvedValue(mockUser),
    register: jest.fn<Promise<User>, Parameters<AuthContextValue['register']>>().mockResolvedValue(mockUser),
    loginWithOAuth: jest
      .fn<Promise<User>, Parameters<AuthContextValue['loginWithOAuth']>>()
      .mockResolvedValue(mockUser),
    logout: jest.fn<Promise<void>, []>().mockResolvedValue(undefined),
    refreshUser: jest.fn<Promise<User>, []>().mockResolvedValue(mockUser),
    updateProfile: jest
      .fn<Promise<User>, Parameters<AuthContextValue['updateProfile']>>()
      .mockResolvedValue(mockUser),
    completeOnboarding: jest.fn<Promise<void>, []>().mockResolvedValue(undefined),
    skipOnboarding: jest.fn<Promise<void>, []>().mockResolvedValue(undefined),
    setPendingDeepLink: jest.fn<void, [string | null]>(),
    consumePendingDeepLink: jest.fn<string | null, []>().mockReturnValue(null),
    ...overrides,
  };
}

function createMockBiometric(overrides: Partial<BiometricContextValue> = {}): BiometricContextValue {
  return {
    capability: {
      hasHardware: true,
      isEnrolled: true,
      isAvailable: true,
      types: [2],
      biometryType: 'face',
      label: 'Face ID',
    },
    isEnabled: false,
    isLocked: false,
    isChecking: false,
    isAuthenticating: false,
    error: null,
    enableBiometric: jest.fn<Promise<boolean>, []>().mockResolvedValue(true),
    disableBiometric: jest.fn<Promise<void>, []>().mockResolvedValue(undefined),
    unlock: jest.fn<Promise<boolean>, []>().mockResolvedValue(true),
    refreshCapability: jest.fn<ReturnType<BiometricContextValue['refreshCapability']>, []>(),
    clearError: jest.fn<void, []>(),
    ...overrides,
  };
}

function renderOnboarding(
  authOverrides: Partial<AuthContextValue> = {},
  biometricOverrides: Partial<BiometricContextValue> = {},
) {
  const auth = createMockAuth(authOverrides);
  const biometric = createMockBiometric(biometricOverrides);
  const view = render(
    <SafeAreaProvider>
      <ThemeProvider initialMode="light">
        <AuthContext.Provider value={auth}>
          <BiometricContext.Provider value={biometric}>
            <OnboardingScreen />
          </BiometricContext.Provider>
        </AuthContext.Provider>
      </ThemeProvider>
    </SafeAreaProvider>,
  );

  return { ...view, auth, biometric };
}

describe('OnboardingScreen', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('walks through Step 0 -> Step 1 -> Step 2, saves profile, enables biometric, and completes', async () => {
    const { getByTestId, getByText, auth, biometric } = renderOnboarding();

    // Step 0: Welcome
    expect(getByText('Bem-vindo ao StudyWithUs')).toBeTruthy();
    fireEvent.press(getByTestId('onboarding-next-button'));

    // Step 1: Academic profile
    expect(getByText('Personalize seu perfil')).toBeTruthy();
    fireEvent.changeText(getByTestId('onboarding-institution-input'), '  USP  ');
    fireEvent.changeText(getByTestId('onboarding-course-input'), '  Ciência da Computação  ');
    fireEvent.changeText(getByTestId('onboarding-goal-input'), '  2 horas por dia  ');
    fireEvent.press(getByTestId('onboarding-next-button'));

    await waitFor(() => {
      expect(auth.updateProfile).toHaveBeenCalledWith({
        institution: 'USP',
        course: 'Ciência da Computação',
        studyGoal: '2 horas por dia',
      });
      expect(getByText('Proteja sua conta')).toBeTruthy();
    });

    // Step 2: Biometric available -> enable & complete
    fireEvent.press(getByTestId('onboarding-enable-biometric-button'));
    await waitFor(() => {
      expect(biometric.enableBiometric).toHaveBeenCalledTimes(1);
    });

    fireEvent.press(getByTestId('onboarding-complete-button'));
    await waitFor(() => {
      expect(auth.completeOnboarding).toHaveBeenCalledTimes(1);
    });
  });

  it('skips calling updateProfile when Step 1 academic fields are all empty', () => {
    const { getByTestId, getByText, auth } = renderOnboarding();

    // Step 0 -> Step 1
    fireEvent.press(getByTestId('onboarding-next-button'));
    expect(getByText('Personalize seu perfil')).toBeTruthy();

    // Step 1 -> Step 2 without entering any fields
    fireEvent.press(getByTestId('onboarding-next-button'));
    expect(auth.updateProfile).not.toHaveBeenCalled();
    expect(getByText('Proteja sua conta')).toBeTruthy();
  });

  it('shows unavailable info card on Step 2 when biometrics are not available', () => {
    const { getByTestId, getByText, queryByTestId } = renderOnboarding(
      {},
      {
        capability: {
          hasHardware: false,
          isEnrolled: false,
          isAvailable: false,
          types: [],
          biometryType: 'none',
          label: 'Biometria',
        },
      },
    );

    fireEvent.press(getByTestId('onboarding-next-button'));
    fireEvent.press(getByTestId('onboarding-next-button'));

    expect(getByText('Indisponível no momento')).toBeTruthy();
    expect(getByText('Biometria não configurada')).toBeTruthy();
    expect(queryByTestId('onboarding-enable-biometric-button')).toBeNull();
  });

  it('calls skipOnboarding when pressing onboarding-skip-button', async () => {
    const { getByTestId, auth } = renderOnboarding();

    fireEvent.press(getByTestId('onboarding-skip-button'));

    await waitFor(() => {
      expect(auth.skipOnboarding).toHaveBeenCalledTimes(1);
    });
  });
});

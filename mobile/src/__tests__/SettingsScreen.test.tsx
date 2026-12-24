import React from 'react';
import { Appearance, type ColorSchemeName } from 'react-native';
import { fireEvent, render, waitFor } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import type { User } from '@studywithus/shared/types';

import { AuthContext, type AuthContextValue } from '@/context/AuthContext';
import { BiometricContext, type BiometricContextValue } from '@/context/BiometricContext';
import { ThemeProvider, type ThemeMode } from '@/theme';

import SettingsScreen from '../../app/(tabs)/settings';

const mockedUseRouter = jest.mocked(useRouter);

const DEFAULT_USER: User = {
  id: 'user-1',
  username: 'ana.silva',
  name: 'Ana Silva',
  email: 'ana@studywithus.app',
  globalRole: 'USER',
  status: 'ACTIVE',
  lifetimePoints: 500,
  createdAt: '2025-01-01T00:00:00.000Z',
};

function createAuthValue(overrides: Partial<AuthContextValue> = {}): AuthContextValue {
  return {
    user: DEFAULT_USER,
    status: 'authenticated',
    isLoading: false,
    isAuthenticated: true,
    needsOnboarding: false,
    pendingDeepLink: null,
    login: jest.fn(),
    register: jest.fn(),
    loginWithOAuth: jest.fn(),
    logout: jest.fn(async () => undefined),
    refreshUser: jest.fn(),
    updateProfile: jest.fn(),
    completeOnboarding: jest.fn(),
    skipOnboarding: jest.fn(),
    setPendingDeepLink: jest.fn(),
    consumePendingDeepLink: jest.fn(() => null),
    ...overrides,
  };
}

function createBiometricValue(
  overrides: Partial<BiometricContextValue> = {},
): BiometricContextValue {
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
    enableBiometric: jest.fn(async () => true),
    disableBiometric: jest.fn(async () => undefined),
    unlock: jest.fn(async () => true),
    refreshCapability: jest.fn(),
    clearError: jest.fn(),
    ...overrides,
  };
}

function renderSettings(options?: {
  initialMode?: ThemeMode;
  auth?: Partial<AuthContextValue>;
  biometric?: Partial<BiometricContextValue>;
}) {
  const authValue = createAuthValue(options?.auth);
  const biometricValue = createBiometricValue(options?.biometric);

  const view = render(
    <SafeAreaProvider>
      <ThemeProvider initialMode={options?.initialMode ?? 'light'}>
        <AuthContext.Provider value={authValue}>
          <BiometricContext.Provider value={biometricValue}>
            <SettingsScreen />
          </BiometricContext.Provider>
        </AuthContext.Provider>
      </ThemeProvider>
    </SafeAreaProvider>,
  );

  return { ...view, authValue, biometricValue };
}

describe('SettingsScreen', () => {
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

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('switches theme between Claro, Escuro, and Sistema and updates resolved-theme-badge', () => {
    jest.spyOn(Appearance, 'getColorScheme').mockReturnValue('dark' as ColorSchemeName);

    const { getByTestId, getByText } = renderSettings({ initialMode: 'light' });

    expect(getByTestId('resolved-theme-badge')).toBeTruthy();
    expect(getByText('Ativo: Claro')).toBeTruthy();

    fireEvent.press(getByTestId('theme-option-dark'));
    expect(getByText('Ativo: Escuro')).toBeTruthy();

    fireEvent.press(getByTestId('theme-option-light'));
    expect(getByText('Ativo: Claro')).toBeTruthy();

    fireEvent.press(getByTestId('theme-option-system'));
    expect(getByText('Ativo: Escuro')).toBeTruthy();
  });

  it('enables biometric lock and shows activation feedback', async () => {
    const enableBiometric = jest.fn(async () => true);
    const { getByTestId, getByText } = renderSettings({
      biometric: { isEnabled: false, enableBiometric },
    });

    fireEvent(getByTestId('biometric-toggle'), 'valueChange', true);

    await waitFor(() => {
      expect(enableBiometric).toHaveBeenCalledTimes(1);
      expect(getByTestId('settings-biometric-status')).toBeTruthy();
      expect(getByText('Bloqueio por Face ID ativado.')).toBeTruthy();
    });
  });

  it('disables biometric lock and shows deactivation feedback', async () => {
    const disableBiometric = jest.fn(async () => undefined);
    const { getByTestId, getByText } = renderSettings({
      biometric: { isEnabled: true, disableBiometric },
    });

    fireEvent(getByTestId('biometric-toggle'), 'valueChange', false);

    await waitFor(() => {
      expect(disableBiometric).toHaveBeenCalledTimes(1);
      expect(getByTestId('settings-biometric-status')).toBeTruthy();
      expect(getByText('Bloqueio por Face ID desativado.')).toBeTruthy();
    });
  });

  it('displays biometric error feedback when present', () => {
    const { getByTestId, getByText, queryByTestId } = renderSettings({
      biometric: { error: 'Falha ao validar biometria.' },
    });

    expect(getByTestId('settings-biometric-error')).toBeTruthy();
    expect(getByText('Falha ao validar biometria.')).toBeTruthy();
    expect(queryByTestId('settings-biometric-status')).toBeNull();
  });

  it('navigates to /security/two-factor with USER subtitle variant', () => {
    const { getByTestId, getByText } = renderSettings({
      auth: { user: { ...DEFAULT_USER, globalRole: 'USER' } },
    });

    expect(getByText('Informações de segurança da conta')).toBeTruthy();

    fireEvent.press(getByTestId('settings-two-factor-button'));
    expect(mockPush).toHaveBeenCalledWith('/security/two-factor');
  });

  it('navigates to /security/two-factor with ADMIN subtitle variant', () => {
    const { getByTestId, getByText } = renderSettings({
      auth: { user: { ...DEFAULT_USER, globalRole: 'ADMIN' } },
    });

    expect(getByText('Configurar ou gerenciar 2FA')).toBeTruthy();

    fireEvent.press(getByTestId('settings-two-factor-button'));
    expect(mockPush).toHaveBeenCalledWith('/security/two-factor');
  });

  it('calls logout when logout-button is pressed', async () => {
    const logout = jest.fn(async () => undefined);
    const { getByTestId } = renderSettings({ auth: { logout } });

    fireEvent.press(getByTestId('logout-button'));

    await waitFor(() => {
      expect(logout).toHaveBeenCalledTimes(1);
    });
  });
});

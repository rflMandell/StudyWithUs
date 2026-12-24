import React from 'react';
import * as Clipboard from 'expo-clipboard';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { fireEvent, render, waitFor } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import type {
  AdminSecuritySession,
  TwoFactorSetupResponse,
  TwoFactorVerifyResponse,
  User,
} from '@studywithus/shared/types';

import { AuthContext, type AuthContextValue } from '@/context/AuthContext';
import * as authService from '@/services/authService';
import { ThemeProvider } from '@/theme';
import TwoFactorScreen from '../../app/security/two-factor';

jest.mock('@/services/authService', () => {
  const actual = jest.requireActual<typeof import('@/services/authService')>('@/services/authService');
  return {
    ...actual,
    getTwoFactorSession: jest.fn(),
    setupTwoFactor: jest.fn(),
    verifyTwoFactor: jest.fn(),
    disableTwoFactor: jest.fn(),
  };
});

const adminUser: User = {
  id: 'admin-1',
  username: 'admin',
  name: 'Admin User',
  email: 'admin@studywithus.com',
  status: 'ACTIVE',
  globalRole: 'ADMIN',
  lifetimePoints: 500,
  createdAt: '2026-01-01T00:00:00.000Z',
};

const regularUser: User = {
  id: 'user-1',
  username: 'estudante',
  name: 'Estudante',
  email: 'estudante@studywithus.com',
  status: 'ACTIVE',
  globalRole: 'USER',
  lifetimePoints: 100,
  createdAt: '2026-01-01T00:00:00.000Z',
};

const disabledSession: AdminSecuritySession = {
  userId: adminUser.id,
  username: adminUser.username,
  email: adminUser.email,
  name: adminUser.name,
  globalRole: 'ADMIN',
  totpEnabled: false,
  totpEligible: true,
  accessTokenTtlSeconds: 900,
};

const setupResponse: TwoFactorSetupResponse = {
  secret: 'JBSWY3DPEHPK3PXP',
  otpAuthUri: 'otpauth://totp/StudyWithUs:admin?secret=JBSWY3DPEHPK3PXP&issuer=StudyWithUs',
};

const verifyResponse: TwoFactorVerifyResponse = {
  totpEnabled: true,
};

function createMockAuth(user: User | null, isAuthenticated: boolean): AuthContextValue {
  return {
    user,
    status: isAuthenticated ? 'authenticated' : 'unauthenticated',
    isLoading: false,
    isAuthenticated,
    needsOnboarding: false,
    pendingDeepLink: null,
    login: jest.fn<Promise<User>, Parameters<AuthContextValue['login']>>(),
    register: jest.fn<Promise<User>, Parameters<AuthContextValue['register']>>(),
    loginWithOAuth: jest.fn<Promise<User>, Parameters<AuthContextValue['loginWithOAuth']>>(),
    logout: jest.fn<Promise<void>, []>().mockResolvedValue(undefined),
    refreshUser: jest.fn<Promise<User>, []>(),
    updateProfile: jest.fn<Promise<User>, Parameters<AuthContextValue['updateProfile']>>(),
    completeOnboarding: jest.fn<Promise<void>, []>().mockResolvedValue(undefined),
    skipOnboarding: jest.fn<Promise<void>, []>().mockResolvedValue(undefined),
    setPendingDeepLink: jest.fn<void, [string | null]>(),
    consumePendingDeepLink: jest.fn<string | null, []>().mockReturnValue(null),
  };
}

function renderTwoFactor(user: User | null, isAuthenticated: boolean) {
  const auth = createMockAuth(user, isAuthenticated);
  return render(
    <SafeAreaProvider>
      <ThemeProvider initialMode="light">
        <AuthContext.Provider value={auth}>
          <TwoFactorScreen />
        </AuthContext.Provider>
      </ThemeProvider>
    </SafeAreaProvider>,
  );
}

describe('TwoFactorScreen', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.mocked(useLocalSearchParams).mockReturnValue({});
    jest.mocked(authService.getTwoFactorSession).mockResolvedValue(disabledSession);
    jest.mocked(authService.setupTwoFactor).mockResolvedValue(setupResponse);
    jest.mocked(authService.verifyTwoFactor).mockResolvedValue(verifyResponse);
    jest.mocked(authService.disableTwoFactor).mockResolvedValue(undefined);
  });

  it('completes full ADMIN 2FA setup, copy, validation, verify, and disable lifecycle', async () => {
    const { getByTestId, findByTestId, getByText } = renderTwoFactor(adminUser, true);

    // Wait for session load showing disabled state
    await findByTestId('two-factor-setup-button');
    expect(authService.getTwoFactorSession).toHaveBeenCalledTimes(1);
    expect(getByText('2FA Desativado')).toBeTruthy();

    // Generate secret and URI
    fireEvent.press(getByTestId('two-factor-setup-button'));
    const secretText = await findByTestId('two-factor-secret');
    expect(secretText.props.children).toBe(setupResponse.secret);
    expect(getByTestId('two-factor-uri').props.children).toBe(setupResponse.otpAuthUri);
    expect(authService.setupTwoFactor).toHaveBeenCalledTimes(1);

    // Copy secret to clipboard
    fireEvent.press(getByTestId('two-factor-copy-button'));
    await waitFor(() => {
      expect(Clipboard.setStringAsync).toHaveBeenCalledWith(setupResponse.secret);
    });
    expect(getByText('Chave copiada para a área de transferência.')).toBeTruthy();

    // Validate invalid TOTP code client-side
    fireEvent.changeText(getByTestId('two-factor-verify-input'), '123');
    fireEvent.press(getByTestId('two-factor-verify-button'));
    expect(getByText('O código 2FA deve conter exatamente 6 dígitos numéricos.')).toBeTruthy();
    expect(authService.verifyTwoFactor).not.toHaveBeenCalled();

    // Verify with valid 6-digit code -> transitions to 2FA Ativo
    fireEvent.changeText(getByTestId('two-factor-verify-input'), '123456');
    fireEvent.press(getByTestId('two-factor-verify-button'));

    await waitFor(() => {
      expect(authService.verifyTwoFactor).toHaveBeenCalledWith('123456');
      expect(getByText('2FA Ativo')).toBeTruthy();
    });

    // Disable with valid 6-digit code -> transitions back to 2FA Desativado
    fireEvent.changeText(getByTestId('two-factor-disable-input'), '654321');
    fireEvent.press(getByTestId('two-factor-disable-button'));

    await waitFor(() => {
      expect(authService.disableTwoFactor).toHaveBeenCalledWith('654321');
      expect(getByText('2FA Desativado')).toBeTruthy();
    });
  });

  it('does not call getTwoFactorSession for regular USER and navigates to settings', () => {
    const router = useRouter();
    const { getByTestId, getByText } = renderTwoFactor(regularUser, true);

    expect(authService.getTwoFactorSession).not.toHaveBeenCalled();
    expect(getByText('Não aplicável ao seu perfil')).toBeTruthy();
    expect(getByText('Reservado para contas administrativas')).toBeTruthy();

    fireEvent.press(getByTestId('two-factor-go-settings-button'));
    expect(router.replace).toHaveBeenCalledWith('/(tabs)/settings');
  });

  it('renders recovery instructions in recovery mode and navigates to login', () => {
    jest.mocked(useLocalSearchParams).mockReturnValue({ mode: 'recovery' });
    const router = useRouter();
    const { getByTestId, getByText } = renderTwoFactor(null, false);

    expect(authService.getTwoFactorSession).not.toHaveBeenCalled();
    expect(getByText('Ajuda e recuperação 2FA')).toBeTruthy();
    expect(getByText('1. Confira o relógio do aparelho')).toBeTruthy();
    expect(getByText('2. Use o aplicativo autenticador correto')).toBeTruthy();
    expect(getByText('3. Perdeu acesso ao autenticador?')).toBeTruthy();

    fireEvent.press(getByTestId('two-factor-go-login-button'));
    expect(router.replace).toHaveBeenCalledWith('/(auth)/login');
  });
});

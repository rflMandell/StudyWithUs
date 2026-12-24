import React from 'react';
import * as AppleAuthentication from 'expo-apple-authentication';
import { useRouter } from 'expo-router';
import { fireEvent, render, waitFor } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import type { User } from '@studywithus/shared/types';

import { AuthContext, type AuthContextValue } from '@/context/AuthContext';
import { ThemeProvider } from '@/theme';
import LoginScreen from '../../app/(auth)/login';

const mockUser: User = {
  id: 'user-1',
  username: 'ana.silva',
  name: 'Ana Silva',
  email: 'ana@studywithus.com',
  status: 'ACTIVE',
  globalRole: 'USER',
  lifetimePoints: 120,
  createdAt: '2026-01-01T00:00:00.000Z',
};

function createMockAuth(overrides: Partial<AuthContextValue> = {}): AuthContextValue {
  return {
    user: null,
    status: 'unauthenticated',
    isLoading: false,
    isAuthenticated: false,
    needsOnboarding: false,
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

function createApiError(status: number, code: string, message = 'Erro') {
  return {
    response: {
      status,
      data: { code, message },
    },
  };
}

function renderLogin(authOverrides: Partial<AuthContextValue> = {}) {
  const auth = createMockAuth(authOverrides);
  const view = render(
    <SafeAreaProvider>
      <ThemeProvider initialMode="light">
        <AuthContext.Provider value={auth}>
          <LoginScreen />
        </AuthContext.Provider>
      </ThemeProvider>
    </SafeAreaProvider>,
  );

  return { ...view, auth };
}

describe('LoginScreen', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.mocked(AppleAuthentication.isAvailableAsync).mockResolvedValue(true);
  });

  it('shows validation error on empty submit', async () => {
    const { getByTestId, findByTestId, getByText, auth } = renderLogin();

    await findByTestId('apple-auth-button');
    fireEvent.press(getByTestId('login-submit-button'));

    const errorAlert = await findByTestId('login-error');
    expect(errorAlert).toBeTruthy();
    expect(getByText('Por favor, informe usuário/e-mail e senha.')).toBeTruthy();
    expect(auth.login).not.toHaveBeenCalled();
  });

  it('calls authContext.login with trimmed identifier and password on success', async () => {
    const login = jest.fn<Promise<User>, Parameters<AuthContextValue['login']>>().mockResolvedValue(mockUser);
    const { getByTestId, findByTestId, queryByTestId } = renderLogin({ login });

    await findByTestId('apple-auth-button');
    fireEvent.changeText(getByTestId('login-username-input'), '  ana@studywithus.com  ');
    fireEvent.changeText(getByTestId('login-password-input'), 'Senha123');
    fireEvent.press(getByTestId('login-submit-button'));

    await waitFor(() => {
      expect(login).toHaveBeenCalledWith({
        usernameOrEmail: 'ana@studywithus.com',
        password: 'Senha123',
      });
    });
    expect(queryByTestId('login-error')).toBeNull();
  });

  it('displays friendly pt-BR error for INVALID_CREDENTIALS', async () => {
    const login = jest
      .fn<Promise<User>, Parameters<AuthContextValue['login']>>()
      .mockRejectedValue(createApiError(401, 'INVALID_CREDENTIALS', 'Invalid credentials'));

    const { getByTestId, findByTestId, getByText } = renderLogin({ login });

    await findByTestId('apple-auth-button');
    fireEvent.changeText(getByTestId('login-username-input'), 'ana@studywithus.com');
    fireEvent.changeText(getByTestId('login-password-input'), 'WrongPass1');
    fireEvent.press(getByTestId('login-submit-button'));

    await findByTestId('login-error');
    expect(getByText('Usuário, e-mail ou senha inválidos.')).toBeTruthy();
  });

  it('toggles password visibility with login-toggle-password', async () => {
    const { getByTestId, findByTestId } = renderLogin();

    await findByTestId('apple-auth-button');
    const passwordInput = getByTestId('login-password-input');
    const toggleButton = getByTestId('login-toggle-password');

    expect(passwordInput.props.secureTextEntry).toBe(true);

    fireEvent.press(toggleButton);
    expect(getByTestId('login-password-input').props.secureTextEntry).toBe(false);

    fireEvent.press(toggleButton);
    expect(getByTestId('login-password-input').props.secureTextEntry).toBe(true);
  });

  it('handles full 2FA/TOTP challenge flow cleanly', async () => {
    const login = jest
      .fn<Promise<User>, Parameters<AuthContextValue['login']>>()
      .mockRejectedValueOnce(createApiError(401, 'TOTP_REQUIRED', 'TOTP required'))
      .mockRejectedValueOnce(createApiError(401, 'INVALID_TOTP_CODE', 'Invalid TOTP'))
      .mockResolvedValueOnce(mockUser);

    const { getByTestId, findByTestId, getByText, queryByTestId } = renderLogin({ login });

    await findByTestId('apple-auth-button');
    fireEvent.changeText(getByTestId('login-username-input'), 'admin@studywithus.com');
    fireEvent.changeText(getByTestId('login-password-input'), 'AdminPass1');
    fireEvent.press(getByTestId('login-submit-button'));

    // TOTP_REQUIRED reveals input while preserving username/password
    const totpInput = await findByTestId('login-totp-input');
    expect(totpInput).toBeTruthy();
    expect(getByTestId('login-username-input').props.value).toBe('admin@studywithus.com');
    expect(getByTestId('login-password-input').props.value).toBe('AdminPass1');
    expect(getByText('Informe o código 2FA de 6 dígitos do seu autenticador.')).toBeTruthy();

    // Client-side validation for empty/invalid TOTP code
    fireEvent.press(getByTestId('login-submit-button'));
    expect(getByText('Informe o código de 6 dígitos.')).toBeTruthy();
    expect(login).toHaveBeenCalledTimes(1);

    fireEvent.changeText(getByTestId('login-totp-input'), '123');
    fireEvent.press(getByTestId('login-submit-button'));
    expect(getByText('O código 2FA deve conter exatamente 6 dígitos numéricos.')).toBeTruthy();
    expect(login).toHaveBeenCalledTimes(1);

    // INVALID_TOTP_CODE keeps input visible and shows friendly error
    fireEvent.changeText(getByTestId('login-totp-input'), '111111');
    fireEvent.press(getByTestId('login-submit-button'));

    await waitFor(() => {
      expect(login).toHaveBeenCalledTimes(2);
      expect(login).toHaveBeenLastCalledWith({
        usernameOrEmail: 'admin@studywithus.com',
        password: 'AdminPass1',
        totpCode: '111111',
      });
    });
    expect(getByText('Código 2FA inválido ou expirado. Tente novamente.')).toBeTruthy();
    expect(getByTestId('login-totp-input')).toBeTruthy();

    // Valid 6-digit code submits and succeeds
    fireEvent.changeText(getByTestId('login-totp-input'), '654321');
    fireEvent.press(getByTestId('login-submit-button'));

    await waitFor(() => {
      expect(login).toHaveBeenCalledTimes(3);
      expect(login).toHaveBeenLastCalledWith({
        usernameOrEmail: 'admin@studywithus.com',
        password: 'AdminPass1',
        totpCode: '654321',
      });
    });
    expect(queryByTestId('login-error')).toBeNull();
  });

  it('renders social auth buttons and triggers loginWithOAuth for Apple Sign-In', async () => {
    const loginWithOAuth = jest
      .fn<Promise<User>, Parameters<AuthContextValue['loginWithOAuth']>>()
      .mockResolvedValue(mockUser);

    const { getByTestId, findByTestId } = renderLogin({ loginWithOAuth });

    expect(getByTestId('google-auth-button')).toBeTruthy();
    const appleButton = await findByTestId('apple-auth-button');

    fireEvent.press(appleButton);

    await waitFor(() => {
      expect(AppleAuthentication.signInAsync).toHaveBeenCalledTimes(1);
      expect(loginWithOAuth).toHaveBeenCalledWith('apple', {
        idToken: 'mock-apple-id-token',
        name: 'Ana Silva',
      });
    });
  });

  it('navigates to register and 2FA recovery screens on link press', async () => {
    const router = useRouter();
    const { getByTestId, findByTestId } = renderLogin();

    await findByTestId('apple-auth-button');

    fireEvent.press(getByTestId('login-register-link'));
    expect(router.push).toHaveBeenCalledWith('/(auth)/register');

    fireEvent.press(getByTestId('login-recovery-link'));
    expect(router.push).toHaveBeenCalledWith('/security/two-factor?mode=recovery');
  });
});

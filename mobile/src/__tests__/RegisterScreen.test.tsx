import React from 'react';
import * as AppleAuthentication from 'expo-apple-authentication';
import { useRouter } from 'expo-router';
import { fireEvent, render, waitFor } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import type { User } from '@studywithus/shared/types';

import { AuthContext, type AuthContextValue } from '@/context/AuthContext';
import { ThemeProvider } from '@/theme';
import RegisterScreen from '../../app/(auth)/register';

const mockUser: User = {
  id: 'user-2',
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

function createApiError(status: number, code: string, message = 'Conflict') {
  return {
    response: {
      status,
      data: { code, message },
    },
  };
}

function renderRegister(authOverrides: Partial<AuthContextValue> = {}) {
  const auth = createMockAuth(authOverrides);
  const view = render(
    <SafeAreaProvider>
      <ThemeProvider initialMode="light">
        <AuthContext.Provider value={auth}>
          <RegisterScreen />
        </AuthContext.Provider>
      </ThemeProvider>
    </SafeAreaProvider>,
  );

  return { ...view, auth };
}

function fillValidForm(getByTestId: ReturnType<typeof renderRegister>['getByTestId']) {
  fireEvent.changeText(getByTestId('register-name-input'), '  Ana Silva  ');
  fireEvent.changeText(getByTestId('register-username-input'), '  ana.silva  ');
  fireEvent.changeText(getByTestId('register-email-input'), '  ana@studywithus.com  ');
  fireEvent.changeText(getByTestId('register-password-input'), 'Senha123');
  fireEvent.changeText(getByTestId('register-confirm-password-input'), 'Senha123');
}

describe('RegisterScreen', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.mocked(AppleAuthentication.isAvailableAsync).mockResolvedValue(true);
  });

  it('validates empty fields using shared rules', async () => {
    const { getByTestId, findByTestId, getByText, auth } = renderRegister();

    await findByTestId('apple-auth-button');
    fireEvent.press(getByTestId('register-submit-button'));

    expect(getByText('O nome é obrigatório.')).toBeTruthy();
    expect(getByText('O nome de usuário deve ter entre 3 e 30 caracteres.')).toBeTruthy();
    expect(getByText('E-mail é obrigatório.')).toBeTruthy();
    expect(getByText('A senha é obrigatória.')).toBeTruthy();
    expect(getByText('Confirme sua senha.')).toBeTruthy();
    expect(auth.register).not.toHaveBeenCalled();
  });

  it('validates invalid name, username, email, weak password, and mismatched confirmPassword', async () => {
    const { getByTestId, findByTestId, getByText, auth } = renderRegister();

    await findByTestId('apple-auth-button');

    fireEvent.changeText(getByTestId('register-name-input'), 'A');
    fireEvent.changeText(getByTestId('register-username-input'), 'ana silva');
    fireEvent.changeText(getByTestId('register-email-input'), 'email-invalido');
    fireEvent.changeText(getByTestId('register-password-input'), 'abc12');
    fireEvent.changeText(getByTestId('register-confirm-password-input'), 'diferente');
    fireEvent.press(getByTestId('register-submit-button'));

    expect(getByText('O nome deve ter entre 2 e 100 caracteres.')).toBeTruthy();
    expect(
      getByText('O nome de usuário pode conter apenas letras, números, ponto, hífen e sublinhado.'),
    ).toBeTruthy();
    expect(getByText('Informe um e-mail válido.')).toBeTruthy();
    expect(getByText('A senha deve ter pelo menos 8 caracteres.')).toBeTruthy();
    expect(getByText('As senhas não conferem.')).toBeTruthy();
    expect(auth.register).not.toHaveBeenCalled();

    // Password with length >= 8 but missing numbers
    fireEvent.changeText(getByTestId('register-password-input'), 'abcdefgh');
    fireEvent.press(getByTestId('register-submit-button'));

    expect(getByText('A senha deve conter pelo menos uma letra e um número.')).toBeTruthy();
    expect(auth.register).not.toHaveBeenCalled();
  });

  it('calls authContext.register with trimmed values on successful submission', async () => {
    const register = jest
      .fn<Promise<User>, Parameters<AuthContextValue['register']>>()
      .mockResolvedValue(mockUser);

    const { getByTestId, findByTestId, queryByTestId } = renderRegister({ register });

    await findByTestId('apple-auth-button');
    fillValidForm(getByTestId);
    fireEvent.press(getByTestId('register-submit-button'));

    await waitFor(() => {
      expect(register).toHaveBeenCalledWith({
        name: 'Ana Silva',
        username: 'ana.silva',
        email: 'ana@studywithus.com',
        password: 'Senha123',
      });
    });
    expect(queryByTestId('register-error')).toBeNull();
  });

  it('surfaces 409 USERNAME_ALREADY_EXISTS error in register-error', async () => {
    const register = jest
      .fn<Promise<User>, Parameters<AuthContextValue['register']>>()
      .mockRejectedValue(createApiError(409, 'USERNAME_ALREADY_EXISTS'));

    const { getByTestId, findByTestId, getByText } = renderRegister({ register });

    await findByTestId('apple-auth-button');
    fillValidForm(getByTestId);
    fireEvent.press(getByTestId('register-submit-button'));

    const errorAlert = await findByTestId('register-error');
    expect(errorAlert).toBeTruthy();
    expect(getByText('Este nome de usuário já está em uso.')).toBeTruthy();
  });

  it('surfaces 409 EMAIL_ALREADY_EXISTS error in register-error', async () => {
    const register = jest
      .fn<Promise<User>, Parameters<AuthContextValue['register']>>()
      .mockRejectedValue(createApiError(409, 'EMAIL_ALREADY_EXISTS'));

    const { getByTestId, findByTestId, getByText } = renderRegister({ register });

    await findByTestId('apple-auth-button');
    fillValidForm(getByTestId);
    fireEvent.press(getByTestId('register-submit-button'));

    const errorAlert = await findByTestId('register-error');
    expect(errorAlert).toBeTruthy();
    expect(getByText('Este e-mail já está cadastrado.')).toBeTruthy();
  });

  it('navigates to /(auth)/login when clicking login link', async () => {
    const router = useRouter();
    const { getByTestId, findByTestId } = renderRegister();

    await findByTestId('apple-auth-button');
    fireEvent.press(getByTestId('register-login-link'));

    expect(router.push).toHaveBeenCalledWith('/(auth)/login');
  });
});

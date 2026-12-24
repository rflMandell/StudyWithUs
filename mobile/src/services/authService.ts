import { Platform } from 'react-native';
import { API_ENDPOINTS } from '@studywithus/shared/api';
import type {
  AdminSecuritySession,
  ApiError,
  AuthResponse,
  GlobalRole,
  LoginCredentials,
  OAuthLoginRequest,
  OAuthProvider,
  RegisterData,
  TwoFactorSetupResponse,
  TwoFactorVerifyResponse,
  UpdateUserData,
  User,
} from '@studywithus/shared/types';

import { api, getActiveTokenStorage } from './api';

export function getMobileDeviceId(): string {
  return `mobile-${Platform.OS}`;
}

export interface ExtractedApiError {
  message: string;
  code?: string;
  status?: number;
}

const ERROR_CODE_MESSAGES: Record<string, string> = {
  INVALID_CREDENTIALS: 'Usuário, e-mail ou senha inválidos.',
  TOTP_REQUIRED: 'Informe o código 2FA de 6 dígitos do seu autenticador.',
  INVALID_TOTP_CODE: 'Código 2FA inválido ou expirado. Tente novamente.',
  USERNAME_ALREADY_EXISTS: 'Este nome de usuário já está em uso.',
  EMAIL_ALREADY_EXISTS: 'Este e-mail já está cadastrado.',
  USER_SUSPENDED: 'Esta conta está suspensa ou desativada.',
  EMAIL_NOT_VERIFIED: 'O e-mail desta conta social ainda não foi verificado.',
  OAUTH_PROVIDER_NOT_CONFIGURED:
    'Login social não está configurado no servidor no momento.',
  OAUTH_JWKS_UNAVAILABLE: 'Serviço de autenticação temporariamente indisponível.',
  INVALID_OAUTH_TOKEN:
    'Não foi possível validar sua conta social. Tente novamente.',
  PASSWORD_MISMATCH: 'As senhas informadas não conferem.',
  INVALID_CURRENT_PASSWORD: 'A senha atual está incorreta.',
  SAME_PASSWORD: 'A nova senha deve ser diferente da senha atual.',
};

interface AxiosErrorLike {
  response?: {
    status?: number;
    data?: Partial<ApiError> | null;
  };
  message?: string;
}

function isObjectRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function asAxiosErrorLike(error: unknown): AxiosErrorLike | null {
  if (!isObjectRecord(error)) {
    return null;
  }
  const hasResponse = 'response' in error;
  const hasMessage = typeof error.message === 'string';
  if (!hasResponse && !hasMessage) {
    return null;
  }
  return error as AxiosErrorLike;
}

export function extractApiError(
  error: unknown,
  fallback = 'Ocorreu um erro inesperado. Tente novamente.'
): ExtractedApiError {
  const axiosError = asAxiosErrorLike(error);
  const responseData =
    axiosError?.response?.data && isObjectRecord(axiosError.response.data)
      ? axiosError.response.data
      : undefined;
  const status =
    typeof axiosError?.response?.status === 'number'
      ? axiosError.response.status
      : undefined;
  const code = typeof responseData?.code === 'string' ? responseData.code : undefined;

  if (code && code in ERROR_CODE_MESSAGES) {
    return {
      message: ERROR_CODE_MESSAGES[code],
      code,
      status,
    };
  }

  const serverMessage =
    typeof responseData?.message === 'string' && responseData.message.trim().length > 0
      ? responseData.message
      : undefined;
  const errorMessage =
    typeof axiosError?.message === 'string' && axiosError.message.trim().length > 0
      ? axiosError.message
      : undefined;

  return {
    message: serverMessage ?? errorMessage ?? fallback,
    code,
    status,
  };
}

export async function login(credentials: LoginCredentials): Promise<AuthResponse> {
  const response = await api.post<AuthResponse>(API_ENDPOINTS.AUTH.LOGIN, {
    ...credentials,
    deviceId: credentials.deviceId ?? getMobileDeviceId(),
  });
  await getActiveTokenStorage().setTokens(
    response.data.accessToken,
    response.data.refreshToken
  );
  return response.data;
}

export async function register(data: RegisterData): Promise<AuthResponse> {
  const response = await api.post<AuthResponse>(API_ENDPOINTS.AUTH.REGISTER, {
    ...data,
    deviceId: data.deviceId ?? getMobileDeviceId(),
  });
  await getActiveTokenStorage().setTokens(
    response.data.accessToken,
    response.data.refreshToken
  );
  return response.data;
}

export async function loginWithOAuth(
  provider: OAuthProvider,
  payload: OAuthLoginRequest
): Promise<AuthResponse> {
  const endpoint =
    provider === 'google'
      ? API_ENDPOINTS.AUTH.OAUTH_GOOGLE
      : API_ENDPOINTS.AUTH.OAUTH_APPLE;
  const response = await api.post<AuthResponse>(endpoint, {
    ...payload,
    deviceId: payload.deviceId ?? getMobileDeviceId(),
  });
  await getActiveTokenStorage().setTokens(
    response.data.accessToken,
    response.data.refreshToken
  );
  return response.data;
}

export async function logout(): Promise<void> {
  const tokenStorage = getActiveTokenStorage();
  try {
    const refreshToken = await tokenStorage.getRefreshToken();
    if (refreshToken) {
      await api.post(API_ENDPOINTS.AUTH.LOGOUT, { refreshToken });
    }
  } catch {
    // Ignore logout request errors and always clear local tokens.
  } finally {
    await tokenStorage.clearTokens();
  }
}

export async function getMe(): Promise<User> {
  const response = await api.get<User>(API_ENDPOINTS.USERS.ME);
  return response.data;
}

export async function updateMe(data: UpdateUserData): Promise<User> {
  const response = await api.patch<User>(API_ENDPOINTS.USERS.ME, data);
  return response.data;
}

export async function changePassword(payload: {
  currentPassword: string;
  newPassword: string;
  confirmPassword: string;
}): Promise<void> {
  await api.put(API_ENDPOINTS.USERS.PASSWORD, payload);
}

export function isTwoFactorRole(role?: GlobalRole): boolean {
  return role === 'ADMIN' || role === 'SUPER_ADMIN';
}

export async function getTwoFactorSession(): Promise<AdminSecuritySession> {
  const response = await api.get<AdminSecuritySession>(API_ENDPOINTS.SECURITY.SESSION);
  return response.data;
}

export async function setupTwoFactor(): Promise<TwoFactorSetupResponse> {
  const response = await api.post<TwoFactorSetupResponse>(
    API_ENDPOINTS.SECURITY.TWO_FACTOR_SETUP
  );
  return response.data;
}

export async function verifyTwoFactor(code: string): Promise<TwoFactorVerifyResponse> {
  const response = await api.post<TwoFactorVerifyResponse>(
    API_ENDPOINTS.SECURITY.TWO_FACTOR_VERIFY,
    { code }
  );
  return response.data;
}

export async function disableTwoFactor(code: string): Promise<void> {
  await api.delete(API_ENDPOINTS.SECURITY.TWO_FACTOR_DISABLE, {
    data: { code },
  });
}

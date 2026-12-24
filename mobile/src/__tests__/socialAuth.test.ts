import { AxiosError, type InternalAxiosRequestConfig } from 'axios';
import * as AppleAuthentication from 'expo-apple-authentication';
import { Platform } from 'react-native';
import type { AuthResponse } from '@studywithus/shared/types';

import {
  api,
  configureMobileTokenStorage,
  getActiveTokenStorage,
} from '@/services/api';
import { extractApiError } from '@/services/authService';
import { secureTokenStorage } from '@/services/secureStorage';
import {
  exchangeGoogleIdToken,
  getGoogleAuthConfig,
  isAppleSignInAvailable,
  signInWithApple,
} from '@/services/socialAuthService';

function setPlatformOs(os: typeof Platform.OS): void {
  Object.defineProperty(Platform, 'OS', {
    value: os,
    configurable: true,
  });
}

function makeAuthResponse(accessToken: string, refreshToken: string): AuthResponse {
  return {
    accessToken,
    refreshToken,
    tokenType: 'Bearer',
    expiresIn: 900,
    userId: 'user-oauth-1',
    username: 'ana.oauth',
    email: 'ana@studywithus.com',
    name: 'Ana Silva',
    globalRole: 'USER',
  };
}

function makeApiError(
  config: InternalAxiosRequestConfig,
  status: number,
  code: string,
  message: string,
): AxiosError {
  return new AxiosError(message, String(status), config, undefined, {
    data: {
      timestamp: '2026-12-24T00:00:00Z',
      status,
      code,
      message,
      path: config.url ?? '',
      traceId: 'trace-123',
    },
    status,
    statusText: 'Error',
    headers: {},
    config,
  });
}

describe('socialAuthService', () => {
  const originalAdapter = api.defaults.adapter;
  const originalStorage = getActiveTokenStorage();
  const originalPlatformOs = Platform.OS;
  const originalWebClientId = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID;
  const originalIosClientId = process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID;
  const originalAndroidClientId = process.env.EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID;

  const isAvailableMock = jest.mocked(AppleAuthentication.isAvailableAsync);
  const appleSignInMock = jest.mocked(AppleAuthentication.signInAsync);

  beforeEach(() => {
    jest.clearAllMocks();
    configureMobileTokenStorage(secureTokenStorage);
    isAvailableMock.mockResolvedValue(true);
    appleSignInMock.mockResolvedValue({
      identityToken: 'apple-id-token-123',
      fullName: {
        namePrefix: null,
        givenName: 'Ana',
        middleName: null,
        familyName: 'Silva',
        nameSuffix: null,
        nickname: null,
      },
      email: 'ana@studywithus.com',
      user: 'apple-user-123',
      realUserStatus: 2,
      state: null,
      authorizationCode: null,
    });
  });

  afterEach(() => {
    api.defaults.adapter = originalAdapter;
    configureMobileTokenStorage(originalStorage);
    setPlatformOs(originalPlatformOs);

    if (originalWebClientId === undefined) {
      delete process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID;
    } else {
      process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID = originalWebClientId;
    }
    if (originalIosClientId === undefined) {
      delete process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID;
    } else {
      process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID = originalIosClientId;
    }
    if (originalAndroidClientId === undefined) {
      delete process.env.EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID;
    } else {
      process.env.EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID = originalAndroidClientId;
    }
  });

  describe('isAppleSignInAvailable', () => {
    it('returns true when available, false when unavailable, and false on error', async () => {
      isAvailableMock.mockResolvedValueOnce(true);
      expect(await isAppleSignInAvailable()).toBe(true);

      isAvailableMock.mockResolvedValueOnce(false);
      expect(await isAppleSignInAvailable()).toBe(false);

      isAvailableMock.mockRejectedValueOnce(new Error('Not supported'));
      expect(await isAppleSignInAvailable()).toBe(false);
    });
  });

  describe('signInWithApple', () => {
    it('posts identityToken and fullName to /auth/oauth/apple and persists tokens', async () => {
      let capturedUrl: string | undefined;
      let capturedBody: unknown;

      api.defaults.adapter = async (config) => {
        capturedUrl = config.url;
        capturedBody = config.data ? JSON.parse(String(config.data)) : undefined;
        return {
          data: makeAuthResponse('apple-access', 'apple-refresh'),
          status: 200,
          statusText: 'OK',
          headers: {},
          config,
        };
      };

      const result = await signInWithApple();

      expect(result.status).toBe('success');
      if (result.status === 'success') {
        expect(result.response.accessToken).toBe('apple-access');
      }
      expect(capturedUrl).toBe('/auth/oauth/apple');
      expect(capturedBody).toEqual(
        expect.objectContaining({
          idToken: 'apple-id-token-123',
          name: 'Ana Silva',
        }),
      );
      expect(await secureTokenStorage.getAccessToken()).toBe('apple-access');
      expect(await secureTokenStorage.getRefreshToken()).toBe('apple-refresh');
    });

    it('returns cancelled when Apple Sign-In throws ERR_REQUEST_CANCELED', async () => {
      appleSignInMock.mockRejectedValueOnce({ code: 'ERR_REQUEST_CANCELED' });
      const adapterSpy = jest.fn();
      api.defaults.adapter = adapterSpy;

      const result = await signInWithApple();

      expect(result).toEqual({ status: 'cancelled' });
      expect(adapterSpy).not.toHaveBeenCalled();
      expect(await secureTokenStorage.getAccessToken()).toBeNull();
    });

    it('throws when Apple credential is missing identityToken', async () => {
      appleSignInMock.mockResolvedValueOnce({
        identityToken: null,
        fullName: null,
        email: null,
        user: 'apple-user-123',
        realUserStatus: 0,
        state: null,
        authorizationCode: null,
      });

      const adapterSpy = jest.fn();
      api.defaults.adapter = adapterSpy;

      await expect(signInWithApple()).rejects.toThrow(
        'Não foi possível obter o token de identidade da Apple.',
      );
      expect(adapterSpy).not.toHaveBeenCalled();
    });
  });

  describe('getGoogleAuthConfig', () => {
    it('resolves platform-specific client IDs and falls back to web client ID', () => {
      delete process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID;
      delete process.env.EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID;
      delete process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID;

      setPlatformOs('ios');
      expect(getGoogleAuthConfig()).toEqual({
        clientId: '',
        isConfigured: false,
        redirectUri: 'studywithus://oauthredirect',
      });

      process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID = 'web-client-id';
      expect(getGoogleAuthConfig().clientId).toBe('web-client-id');
      expect(getGoogleAuthConfig().isConfigured).toBe(true);

      process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID = 'ios-client-id';
      expect(getGoogleAuthConfig().clientId).toBe('ios-client-id');

      setPlatformOs('android');
      expect(getGoogleAuthConfig().clientId).toBe('web-client-id');

      process.env.EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID = 'android-client-id';
      expect(getGoogleAuthConfig().clientId).toBe('android-client-id');

      setPlatformOs('web');
      expect(getGoogleAuthConfig().clientId).toBe('web-client-id');
    });
  });

  describe('exchangeGoogleIdToken', () => {
    it('posts trimmed idToken to /auth/oauth/google and persists tokens', async () => {
      let capturedUrl: string | undefined;
      let capturedBody: unknown;

      api.defaults.adapter = async (config) => {
        capturedUrl = config.url;
        capturedBody = config.data ? JSON.parse(String(config.data)) : undefined;
        return {
          data: makeAuthResponse('google-access', 'google-refresh'),
          status: 200,
          statusText: 'OK',
          headers: {},
          config,
        };
      };

      const response = await exchangeGoogleIdToken('  google-id-token-456  ');

      expect(response.accessToken).toBe('google-access');
      expect(capturedUrl).toBe('/auth/oauth/google');
      expect(capturedBody).toEqual(
        expect.objectContaining({
          idToken: 'google-id-token-456',
        }),
      );
      expect(await secureTokenStorage.getAccessToken()).toBe('google-access');
      expect(await secureTokenStorage.getRefreshToken()).toBe('google-refresh');
    });

    it('rejects blank tokens without calling the API', async () => {
      const adapterSpy = jest.fn();
      api.defaults.adapter = adapterSpy;

      await expect(exchangeGoogleIdToken('   ')).rejects.toThrow(
        'Não foi possível obter o token de identidade do Google.',
      );
      expect(adapterSpy).not.toHaveBeenCalled();
    });

    it('surfaces OAUTH_PROVIDER_NOT_CONFIGURED and EMAIL_NOT_VERIFIED backend errors', async () => {
      api.defaults.adapter = async (config) => {
        throw makeApiError(
          config,
          503,
          'OAUTH_PROVIDER_NOT_CONFIGURED',
          'Provider not configured',
        );
      };

      let notConfiguredError: unknown;
      try {
        await exchangeGoogleIdToken('valid-token');
      } catch (error) {
        notConfiguredError = error;
      }

      expect(extractApiError(notConfiguredError)).toEqual({
        code: 'OAUTH_PROVIDER_NOT_CONFIGURED',
        status: 503,
        message: 'Login social não está configurado no servidor no momento.',
      });

      api.defaults.adapter = async (config) => {
        throw makeApiError(config, 403, 'EMAIL_NOT_VERIFIED', 'Email not verified');
      };

      let unverifiedEmailError: unknown;
      try {
        await exchangeGoogleIdToken('valid-token');
      } catch (error) {
        unverifiedEmailError = error;
      }

      expect(extractApiError(unverifiedEmailError)).toEqual({
        code: 'EMAIL_NOT_VERIFIED',
        status: 403,
        message: 'O e-mail desta conta social ainda não foi verificado.',
      });
    });
  });
});

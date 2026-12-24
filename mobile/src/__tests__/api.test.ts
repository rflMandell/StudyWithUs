import axios, { AxiosError, AxiosHeaders, type InternalAxiosRequestConfig } from 'axios';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import { createMemoryTokenStorage, type TokenStorage } from '@studywithus/shared/api';
import type { AuthResponse } from '@studywithus/shared/types';

import {
  api,
  configureMobileTokenStorage,
  getActiveTokenStorage,
  resolveApiBaseUrl,
  subscribeUnauthorized,
} from '@/services/api';
import { SECURE_STORAGE_KEYS, secureTokenStorage } from '@/services/secureStorage';

describe('mobile api service', () => {
  const originalEnvUrl = process.env.EXPO_PUBLIC_API_URL;
  const originalAdapter = api.defaults.adapter;
  const originalStorage = getActiveTokenStorage();
  const originalPlatformOs = Platform.OS;

  afterEach(() => {
    if (originalEnvUrl === undefined) {
      delete process.env.EXPO_PUBLIC_API_URL;
    } else {
      process.env.EXPO_PUBLIC_API_URL = originalEnvUrl;
    }
    api.defaults.adapter = originalAdapter;
    configureMobileTokenStorage(originalStorage);
    Object.defineProperty(Platform, 'OS', {
      value: originalPlatformOs,
      configurable: true,
    });
    jest.restoreAllMocks();
  });

  it('resolves base URL from EXPO_PUBLIC_API_URL or platform default', () => {
    delete process.env.EXPO_PUBLIC_API_URL;

    Object.defineProperty(Platform, 'OS', { value: 'ios', configurable: true });
    expect(resolveApiBaseUrl()).toBe('http://localhost:8080/api/v1');

    Object.defineProperty(Platform, 'OS', { value: 'android', configurable: true });
    expect(resolveApiBaseUrl()).toBe('http://10.0.2.2:8080/api/v1');

    process.env.EXPO_PUBLIC_API_URL = 'https://api.studywithus.com/api/v1/';
    expect(resolveApiBaseUrl()).toBe('https://api.studywithus.com/api/v1');
  });

  it('propagates X-Trace-Id and reads tokens from dynamically configured storage', async () => {
    const customStorage: TokenStorage = createMemoryTokenStorage({
      accessToken: 'mobile-access-token',
      refreshToken: 'mobile-refresh-token',
    });
    configureMobileTokenStorage(customStorage);
    expect(getActiveTokenStorage()).toBe(customStorage);

    let capturedConfig: InternalAxiosRequestConfig | undefined;
    api.defaults.adapter = async (config) => {
      capturedConfig = config;
      return {
        data: { ok: true },
        status: 200,
        statusText: 'OK',
        headers: {},
        config,
      };
    };

    await api.get('/health');

    expect(capturedConfig).toBeDefined();
    const headers = capturedConfig?.headers as AxiosHeaders;
    expect(headers.get('X-Trace-Id')).toBeTruthy();
    expect(headers.get('Authorization')).toBe('Bearer mobile-access-token');
  });

  it('notifies and unsubscribes unauthorized listeners on unrecoverable 401', async () => {
    const emptyStorage = createMemoryTokenStorage();
    configureMobileTokenStorage(emptyStorage);

    const listener = jest.fn();
    const unsubscribe = subscribeUnauthorized(listener);

    api.defaults.adapter = async (config) => {
      throw new AxiosError('Unauthorized', '401', config, undefined, {
        data: { message: 'Unauthorized' },
        status: 401,
        statusText: 'Unauthorized',
        headers: {},
        config,
      });
    };

    await expect(api.get('/profile')).rejects.toThrow();
    expect(listener).toHaveBeenCalledTimes(1);

    unsubscribe();
    await expect(api.get('/profile')).rejects.toThrow();
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('persists rotated tokens in secureTokenStorage across a 401 refresh cycle', async () => {
    const setItemMock = jest.mocked(SecureStore.setItemAsync);
    setItemMock.mockClear();

    configureMobileTokenStorage(secureTokenStorage);
    expect(getActiveTokenStorage()).toBe(secureTokenStorage);

    await secureTokenStorage.setTokens('initial-access', 'initial-refresh');
    setItemMock.mockClear();

    const rotatedResponse: AuthResponse = {
      accessToken: 'rotated-access',
      refreshToken: 'rotated-refresh',
      tokenType: 'Bearer',
      expiresIn: 900,
      userId: 'user-1',
      username: 'estudante',
      email: 'estudante@studywithus.com',
      name: 'Estudante',
      globalRole: 'USER',
    };

    const refreshSpy = jest.spyOn(axios, 'post').mockResolvedValue({
      data: rotatedResponse,
    });

    const authorizationHeaders: string[] = [];
    api.defaults.adapter = async (config) => {
      const headers = config.headers as AxiosHeaders;
      const auth = String(headers.get('Authorization') ?? '');
      authorizationHeaders.push(auth);

      if (auth === 'Bearer initial-access') {
        throw new AxiosError('Unauthorized', '401', config, undefined, {
          data: { message: 'Expired' },
          status: 401,
          statusText: 'Unauthorized',
          headers: {},
          config,
        });
      }

      return {
        data: { recovered: true },
        status: 200,
        statusText: 'OK',
        headers: {},
        config,
      };
    };

    const response = await api.get<{ recovered: boolean }>('/users/me');

    expect(response.data).toEqual({ recovered: true });
    expect(authorizationHeaders).toEqual(['Bearer initial-access', 'Bearer rotated-access']);
    expect(refreshSpy).toHaveBeenCalledTimes(1);
    expect(setItemMock).toHaveBeenCalledWith(
      SECURE_STORAGE_KEYS.ACCESS_TOKEN,
      'rotated-access',
      { keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY },
    );
    expect(setItemMock).toHaveBeenCalledWith(
      SECURE_STORAGE_KEYS.REFRESH_TOKEN,
      'rotated-refresh',
      { keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY },
    );
    expect(await secureTokenStorage.getAccessToken()).toBe('rotated-access');
    expect(await secureTokenStorage.getRefreshToken()).toBe('rotated-refresh');
  });
});

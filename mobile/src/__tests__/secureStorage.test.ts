import axios, { AxiosError, AxiosHeaders } from 'axios';
import * as SecureStore from 'expo-secure-store';
import type { AuthResponse } from '@studywithus/shared/types';

import {
  api,
  configureMobileTokenStorage,
  getActiveTokenStorage,
  subscribeUnauthorized,
} from '@/services/api';
import {
  SECURE_STORAGE_KEYS,
  deleteItem,
  getBiometricEnabled,
  getItem,
  getOnboardingCompleted,
  getStoredThemeMode,
  secureTokenStorage,
  setBiometricEnabled,
  setItem,
  setOnboardingCompleted,
  setStoredThemeMode,
} from '@/services/secureStorage';

const EXPECTED_OPTIONS: SecureStore.SecureStoreOptions = {
  keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY,
};

function makeAuthResponse(accessToken: string, refreshToken: string): AuthResponse {
  return {
    accessToken,
    refreshToken,
    tokenType: 'Bearer',
    expiresIn: 900,
    userId: 'user-1',
    username: 'ana.silva',
    email: 'ana@studywithus.com',
    name: 'Ana Silva',
    globalRole: 'USER',
  };
}

describe('secureStorage service', () => {
  const originalAdapter = api.defaults.adapter;
  const originalStorage = getActiveTokenStorage();
  const isAvailableMock = jest.mocked(SecureStore.isAvailableAsync);
  const getItemMock = jest.mocked(SecureStore.getItemAsync);
  const setItemMock = jest.mocked(SecureStore.setItemAsync);
  const deleteItemMock = jest.mocked(SecureStore.deleteItemAsync);

  beforeEach(() => {
    jest.clearAllMocks();
    isAvailableMock.mockResolvedValue(true);
  });

  afterEach(() => {
    api.defaults.adapter = originalAdapter;
    configureMobileTokenStorage(originalStorage);
    jest.restoreAllMocks();
  });

  it('stores, reads, and clears access and refresh tokens with AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY', async () => {
    await secureTokenStorage.setTokens('access-1', 'refresh-1');

    expect(setItemMock).toHaveBeenCalledWith(
      SECURE_STORAGE_KEYS.ACCESS_TOKEN,
      'access-1',
      EXPECTED_OPTIONS,
    );
    expect(setItemMock).toHaveBeenCalledWith(
      SECURE_STORAGE_KEYS.REFRESH_TOKEN,
      'refresh-1',
      EXPECTED_OPTIONS,
    );

    const [accessToken, refreshToken] = await Promise.all([
      secureTokenStorage.getAccessToken(),
      secureTokenStorage.getRefreshToken(),
    ]);

    expect(accessToken).toBe('access-1');
    expect(refreshToken).toBe('refresh-1');
    expect(getItemMock).toHaveBeenCalledWith(SECURE_STORAGE_KEYS.ACCESS_TOKEN, EXPECTED_OPTIONS);
    expect(getItemMock).toHaveBeenCalledWith(SECURE_STORAGE_KEYS.REFRESH_TOKEN, EXPECTED_OPTIONS);

    await secureTokenStorage.clearTokens();

    expect(deleteItemMock).toHaveBeenCalledWith(SECURE_STORAGE_KEYS.ACCESS_TOKEN, EXPECTED_OPTIONS);
    expect(deleteItemMock).toHaveBeenCalledWith(
      SECURE_STORAGE_KEYS.REFRESH_TOKEN,
      EXPECTED_OPTIONS,
    );
    expect(await secureTokenStorage.getAccessToken()).toBeNull();
    expect(await secureTokenStorage.getRefreshToken()).toBeNull();
  });

  it('reads and writes preference helpers including invalid theme fallback', async () => {
    expect(await getBiometricEnabled()).toBe(false);
    await setBiometricEnabled(true);
    expect(await getBiometricEnabled()).toBe(true);
    await setBiometricEnabled(false);
    expect(await getBiometricEnabled()).toBe(false);

    expect(await getOnboardingCompleted()).toBe(false);
    await setOnboardingCompleted(true);
    expect(await getOnboardingCompleted()).toBe(true);
    await setOnboardingCompleted(false);
    expect(await getOnboardingCompleted()).toBe(false);

    expect(await getStoredThemeMode()).toBeNull();
    await setStoredThemeMode('dark');
    expect(await getStoredThemeMode()).toBe('dark');
    await setStoredThemeMode('light');
    expect(await getStoredThemeMode()).toBe('light');
    await setStoredThemeMode('system');
    expect(await getStoredThemeMode()).toBe('system');

    await setItem(SECURE_STORAGE_KEYS.THEME_MODE, 'sepia');
    expect(await getStoredThemeMode()).toBeNull();
  });

  it('falls back to in-memory storage when SecureStore.isAvailableAsync resolves to false', async () => {
    isAvailableMock.mockResolvedValue(false);

    const testKey = 'studywithus.test.unavailable';
    await setItem(testKey, 'memory-value');
    expect(await getItem(testKey)).toBe('memory-value');

    await deleteItem(testKey);
    expect(await getItem(testKey)).toBeNull();

    expect(setItemMock).not.toHaveBeenCalled();
    expect(getItemMock).not.toHaveBeenCalled();
    expect(deleteItemMock).not.toHaveBeenCalled();
  });

  it('falls back to in-memory storage when SecureStore.isAvailableAsync rejects', async () => {
    isAvailableMock.mockRejectedValue(new Error('Keychain unavailable'));

    const testKey = 'studywithus.test.rejected';
    await setItem(testKey, 'fallback-value');
    expect(await getItem(testKey)).toBe('fallback-value');

    await deleteItem(testKey);
    expect(await getItem(testKey)).toBeNull();

    expect(setItemMock).not.toHaveBeenCalled();
    expect(getItemMock).not.toHaveBeenCalled();
    expect(deleteItemMock).not.toHaveBeenCalled();
  });

  it('refreshes tokens on 401, persists rotated tokens in SecureStore, and retries original request', async () => {
    await secureTokenStorage.setTokens('old-access', 'old-refresh');
    configureMobileTokenStorage(secureTokenStorage);
    setItemMock.mockClear();

    const refreshSpy = jest.spyOn(axios, 'post').mockResolvedValue({
      data: makeAuthResponse('new-access', 'new-refresh'),
    });

    const authHeaders: string[] = [];
    api.defaults.adapter = async (config) => {
      const headers = config.headers as AxiosHeaders;
      const authHeader = String(headers.get('Authorization') ?? '');
      authHeaders.push(authHeader);

      if (authHeader === 'Bearer old-access') {
        throw new AxiosError('Unauthorized', '401', config, undefined, {
          data: { message: 'Token expired' },
          status: 401,
          statusText: 'Unauthorized',
          headers: {},
          config,
        });
      }

      return {
        data: { ok: true },
        status: 200,
        statusText: 'OK',
        headers: {},
        config,
      };
    };

    const response = await api.get<{ ok: boolean }>('/users/me');

    expect(response.data).toEqual({ ok: true });
    expect(authHeaders).toEqual(['Bearer old-access', 'Bearer new-access']);

    expect(refreshSpy).toHaveBeenCalledTimes(1);
    expect(refreshSpy).toHaveBeenCalledWith(
      `${api.defaults.baseURL}/auth/refresh`,
      expect.objectContaining({ refreshToken: 'old-refresh' }),
      expect.objectContaining({
        headers: expect.objectContaining({
          'Content-Type': 'application/json',
        }),
      }),
    );

    expect(setItemMock).toHaveBeenCalledWith(
      SECURE_STORAGE_KEYS.ACCESS_TOKEN,
      'new-access',
      EXPECTED_OPTIONS,
    );
    expect(setItemMock).toHaveBeenCalledWith(
      SECURE_STORAGE_KEYS.REFRESH_TOKEN,
      'new-refresh',
      EXPECTED_OPTIONS,
    );
    expect(await secureTokenStorage.getAccessToken()).toBe('new-access');
    expect(await secureTokenStorage.getRefreshToken()).toBe('new-refresh');
  });

  it('clears tokens from SecureStore and notifies unauthorized listeners when refresh fails', async () => {
    await secureTokenStorage.setTokens('expired-access', 'expired-refresh');
    configureMobileTokenStorage(secureTokenStorage);
    deleteItemMock.mockClear();

    const listener = jest.fn();
    const unsubscribe = subscribeUnauthorized(listener);

    jest.spyOn(axios, 'post').mockRejectedValue(new Error('Refresh failed'));

    api.defaults.adapter = async (config) => {
      throw new AxiosError('Unauthorized', '401', config, undefined, {
        data: { message: 'Token expired' },
        status: 401,
        statusText: 'Unauthorized',
        headers: {},
        config,
      });
    };

    try {
      await expect(api.get('/users/me')).rejects.toThrow('Refresh failed');

      expect(deleteItemMock).toHaveBeenCalledWith(
        SECURE_STORAGE_KEYS.ACCESS_TOKEN,
        EXPECTED_OPTIONS,
      );
      expect(deleteItemMock).toHaveBeenCalledWith(
        SECURE_STORAGE_KEYS.REFRESH_TOKEN,
        EXPECTED_OPTIONS,
      );
      expect(await secureTokenStorage.getAccessToken()).toBeNull();
      expect(await secureTokenStorage.getRefreshToken()).toBeNull();
      expect(listener).toHaveBeenCalledTimes(1);
    } finally {
      unsubscribe();
    }
  });
});

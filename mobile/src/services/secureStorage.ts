import * as SecureStore from 'expo-secure-store';
import type { TokenStorage } from '@studywithus/shared/api';

import type { ThemeMode } from '@/theme/tokens';

export const SECURE_STORAGE_KEYS = {
  ACCESS_TOKEN: 'studywithus.auth.access_token',
  REFRESH_TOKEN: 'studywithus.auth.refresh_token',
  BIOMETRIC_ENABLED: 'studywithus.security.biometric_enabled',
  ONBOARDING_COMPLETED: 'studywithus.onboarding.completed',
  THEME_MODE: 'studywithus.ui.theme_mode',
} as const;

export type SecureStorageKey =
  (typeof SECURE_STORAGE_KEYS)[keyof typeof SECURE_STORAGE_KEYS];

const memoryFallback = new Map<string, string>();

const SECURE_STORE_OPTIONS: SecureStore.SecureStoreOptions = {
  keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY,
};

async function isSecureStoreAvailable(): Promise<boolean> {
  try {
    return await SecureStore.isAvailableAsync();
  } catch {
    return false;
  }
}

export async function getItem(key: string): Promise<string | null> {
  if (await isSecureStoreAvailable()) {
    return SecureStore.getItemAsync(key, SECURE_STORE_OPTIONS);
  }
  return memoryFallback.get(key) ?? null;
}

export async function setItem(key: string, value: string): Promise<void> {
  if (await isSecureStoreAvailable()) {
    await SecureStore.setItemAsync(key, value, SECURE_STORE_OPTIONS);
    return;
  }
  memoryFallback.set(key, value);
}

export async function deleteItem(key: string): Promise<void> {
  if (await isSecureStoreAvailable()) {
    await SecureStore.deleteItemAsync(key, SECURE_STORE_OPTIONS);
    return;
  }
  memoryFallback.delete(key);
}

export function createSecureTokenStorage(): TokenStorage {
  return {
    getAccessToken: () => getItem(SECURE_STORAGE_KEYS.ACCESS_TOKEN),
    getRefreshToken: () => getItem(SECURE_STORAGE_KEYS.REFRESH_TOKEN),
    setTokens: async (accessToken: string, refreshToken: string) => {
      await Promise.all([
        setItem(SECURE_STORAGE_KEYS.ACCESS_TOKEN, accessToken),
        setItem(SECURE_STORAGE_KEYS.REFRESH_TOKEN, refreshToken),
      ]);
    },
    clearTokens: async () => {
      await Promise.all([
        deleteItem(SECURE_STORAGE_KEYS.ACCESS_TOKEN),
        deleteItem(SECURE_STORAGE_KEYS.REFRESH_TOKEN),
      ]);
    },
  };
}

export const secureTokenStorage = createSecureTokenStorage();

export async function getBiometricEnabled(): Promise<boolean> {
  const value = await getItem(SECURE_STORAGE_KEYS.BIOMETRIC_ENABLED);
  return value === 'true';
}

export async function setBiometricEnabled(enabled: boolean): Promise<void> {
  await setItem(SECURE_STORAGE_KEYS.BIOMETRIC_ENABLED, enabled ? 'true' : 'false');
}

export async function getOnboardingCompleted(): Promise<boolean> {
  const value = await getItem(SECURE_STORAGE_KEYS.ONBOARDING_COMPLETED);
  return value === 'true';
}

export async function setOnboardingCompleted(completed: boolean): Promise<void> {
  await setItem(
    SECURE_STORAGE_KEYS.ONBOARDING_COMPLETED,
    completed ? 'true' : 'false'
  );
}

function isThemeMode(value: string): value is ThemeMode {
  return value === 'light' || value === 'dark' || value === 'system';
}

export async function getStoredThemeMode(): Promise<ThemeMode | null> {
  const value = await getItem(SECURE_STORAGE_KEYS.THEME_MODE);
  if (value && isThemeMode(value)) {
    return value;
  }
  return null;
}

export async function setStoredThemeMode(mode: ThemeMode): Promise<void> {
  await setItem(SECURE_STORAGE_KEYS.THEME_MODE, mode);
}

import { Platform } from 'react-native';
import { createApiClient, type TokenStorage } from '@studywithus/shared/api';

import { secureTokenStorage } from './secureStorage';

export function resolveApiBaseUrl(): string {
  const configured = process.env.EXPO_PUBLIC_API_URL?.trim();
  if (configured) {
    return configured.replace(/\/$/, '');
  }
  return Platform.OS === 'android'
    ? 'http://10.0.2.2:8080/api/v1'
    : 'http://localhost:8080/api/v1';
}

export const API_BASE_URL = resolveApiBaseUrl();

let activeTokenStorage: TokenStorage = secureTokenStorage;
const unauthorizedListeners = new Set<() => void>();

const delegatingTokenStorage: TokenStorage = {
  getAccessToken: () => activeTokenStorage.getAccessToken(),
  getRefreshToken: () => activeTokenStorage.getRefreshToken(),
  setTokens: (accessToken: string, refreshToken: string) =>
    activeTokenStorage.setTokens(accessToken, refreshToken),
  clearTokens: () => activeTokenStorage.clearTokens(),
};

export function getActiveTokenStorage(): TokenStorage {
  return activeTokenStorage;
}

export function configureMobileTokenStorage(storage: TokenStorage): void {
  activeTokenStorage = storage;
}

export function subscribeUnauthorized(listener: () => void): () => void {
  unauthorizedListeners.add(listener);
  return () => {
    unauthorizedListeners.delete(listener);
  };
}

function notifyUnauthorized(): void {
  unauthorizedListeners.forEach((listener) => {
    listener();
  });
}

export const api = createApiClient({
  baseURL: API_BASE_URL,
  tokenStorage: delegatingTokenStorage,
  deviceId: `mobile-${Platform.OS}`,
  onUnauthorized: notifyUnauthorized,
});

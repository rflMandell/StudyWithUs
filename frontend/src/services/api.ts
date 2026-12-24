import { createApiClient, type TokenStorage } from '@studywithus/shared/api';

const API_BASE_URL = '/api/v1';

const webTokenStorage: TokenStorage = {
  getAccessToken: () => localStorage.getItem('access_token'),
  getRefreshToken: () => localStorage.getItem('refresh_token'),
  setTokens: (accessToken, refreshToken) => {
    localStorage.setItem('access_token', accessToken);
    localStorage.setItem('refresh_token', refreshToken);
  },
  clearTokens: () => {
    localStorage.removeItem('access_token');
    localStorage.removeItem('refresh_token');
  },
};

export const api = createApiClient({
  baseURL: API_BASE_URL,
  tokenStorage: webTokenStorage,
  deviceId: 'web-browser',
  onUnauthorized: () => {
    window.dispatchEvent(new Event('auth:unauthorized'));
  },
});

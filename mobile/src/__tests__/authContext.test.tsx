import React from 'react';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import { createMemoryTokenStorage } from '@studywithus/shared/api';
import type { User } from '@studywithus/shared/types';

import { AuthProvider, useAuth } from '@/context/AuthContext';
import { configureMobileTokenStorage, getActiveTokenStorage } from '@/services/api';
import * as authService from '@/services/authService';
import * as secureStorage from '@/services/secureStorage';

let mockUnauthorizedListener: (() => void) | null = null;

jest.mock('@/services/api', () => {
  const actual = jest.requireActual('@/services/api') as typeof import('@/services/api');
  return {
    ...actual,
    subscribeUnauthorized: jest.fn((listener: () => void) => {
      mockUnauthorizedListener = listener;
      return () => {
        if (mockUnauthorizedListener === listener) {
          mockUnauthorizedListener = null;
        }
      };
    }),
  };
});

jest.mock('@/services/authService', () => ({
  login: jest.fn(),
  register: jest.fn(),
  loginWithOAuth: jest.fn(),
  logout: jest.fn(),
  getMe: jest.fn(),
  updateMe: jest.fn(),
}));

jest.mock('@/services/secureStorage', () => {
  const actual = jest.requireActual(
    '@/services/secureStorage',
  ) as typeof import('@/services/secureStorage');
  return {
    ...actual,
    getOnboardingCompleted: jest.fn(async () => false),
    setOnboardingCompleted: jest.fn(async () => undefined),
  };
});

const mockedAuthService = jest.mocked(authService);
const mockedGetOnboardingCompleted = jest.mocked(secureStorage.getOnboardingCompleted);
const mockedSetOnboardingCompleted = jest.mocked(secureStorage.setOnboardingCompleted);

const SAMPLE_USER: User = {
  id: 'user-1',
  username: 'ana.silva',
  name: 'Ana Silva',
  email: 'ana@studywithus.app',
  isPrivate: false,
  globalRole: 'USER',
  status: 'ACTIVE',
  lifetimePoints: 100,
  currentStreak: 3,
  longestStreak: 7,
  createdAt: '2026-01-01T00:00:00.000Z',
};

const wrapper = ({ children }: { children: React.ReactNode }) => (
  <AuthProvider>{children}</AuthProvider>
);

describe('AuthContext', () => {
  let tokenStorage = createMemoryTokenStorage();

  beforeEach(() => {
    jest.clearAllMocks();
    mockUnauthorizedListener = null;
    tokenStorage = createMemoryTokenStorage();
    configureMobileTokenStorage(tokenStorage);
    mockedAuthService.logout.mockResolvedValue(undefined);
    mockedGetOnboardingCompleted.mockResolvedValue(false);
  });

  it('transitions to unauthenticated on bootstrap when no tokens exist', async () => {
    const { result } = renderHook(() => useAuth(), { wrapper });

    await waitFor(() => {
      expect(result.current.status).toBe('unauthenticated');
    });

    expect(result.current.isAuthenticated).toBe(false);
    expect(result.current.user).toBeNull();
    expect(mockedAuthService.getMe).not.toHaveBeenCalled();
  });

  it('restores valid session on bootstrap and skips onboarding', async () => {
    await tokenStorage.setTokens('access-valid', 'refresh-valid');
    mockedAuthService.getMe.mockResolvedValueOnce(SAMPLE_USER);

    const { result } = renderHook(() => useAuth(), { wrapper });

    await waitFor(() => {
      expect(result.current.status).toBe('authenticated');
    });

    expect(result.current.isAuthenticated).toBe(true);
    expect(result.current.user).toEqual(SAMPLE_USER);
    expect(result.current.needsOnboarding).toBe(false);
  });

  it('clears tokens and sets unauthenticated when bootstrap getMe fails', async () => {
    await tokenStorage.setTokens('expired-access', 'expired-refresh');
    mockedAuthService.getMe.mockRejectedValueOnce(new Error('401 Unauthorized'));

    const { result } = renderHook(() => useAuth(), { wrapper });

    await waitFor(() => {
      expect(result.current.status).toBe('unauthenticated');
    });

    expect(result.current.user).toBeNull();
    expect(await tokenStorage.getAccessToken()).toBeNull();
    expect(await tokenStorage.getRefreshToken()).toBeNull();
  });

  it('clears tokens when login, register, or loginWithOAuth fails', async () => {
    const { result } = renderHook(() => useAuth(), { wrapper });
    await waitFor(() => expect(result.current.status).toBe('unauthenticated'));

    // login failure
    expect(getActiveTokenStorage()).toBe(tokenStorage);
    await tokenStorage.setTokens('partial-1', 'partial-r1');
    const clearSpy = jest.spyOn(tokenStorage, 'clearTokens');
    mockedAuthService.login.mockResolvedValueOnce({} as never);
    mockedAuthService.getMe.mockRejectedValueOnce(new Error('profile fetch failed'));
    let caughtLogin: unknown;
    await act(async () => {
      try {
        await result.current.login({ usernameOrEmail: 'ana', password: 'secret' });
      } catch (err) {
        caughtLogin = err;
      }
    });
    expect((caughtLogin as Error)?.message).toBe('profile fetch failed');
    expect(clearSpy).toHaveBeenCalledTimes(1);
    expect(await tokenStorage.getAccessToken()).toBeNull();
    expect(await tokenStorage.getRefreshToken()).toBeNull();

    // register failure
    await tokenStorage.setTokens('partial-2', 'partial-r2');
    mockedAuthService.register.mockRejectedValueOnce(new Error('email exists'));
    let caughtRegister: unknown;
    await act(async () => {
      try {
        await result.current.register({
          name: 'Ana',
          username: 'ana',
          email: 'ana@studywithus.app',
          password: 'Password1',
        });
      } catch (err) {
        caughtRegister = err;
      }
    });
    expect((caughtRegister as Error)?.message).toBe('email exists');
    expect(clearSpy).toHaveBeenCalledTimes(2);
    expect(await tokenStorage.getAccessToken()).toBeNull();
    expect(await tokenStorage.getRefreshToken()).toBeNull();

    // loginWithOAuth failure
    await tokenStorage.setTokens('partial-3', 'partial-r3');
    mockedAuthService.loginWithOAuth.mockRejectedValueOnce(new Error('invalid token'));
    let caughtOAuth: unknown;
    await act(async () => {
      try {
        await result.current.loginWithOAuth('google', { idToken: 'bad-id-token' });
      } catch (err) {
        caughtOAuth = err;
      }
    });
    expect((caughtOAuth as Error)?.message).toBe('invalid token');
    expect(clearSpy).toHaveBeenCalledTimes(3);
    expect(await tokenStorage.getAccessToken()).toBeNull();
    expect(await tokenStorage.getRefreshToken()).toBeNull();
  });

  it('handles register success by enabling onboarding and completeOnboarding/skipOnboarding', async () => {
    const { result } = renderHook(() => useAuth(), { wrapper });
    await waitFor(() => expect(result.current.status).toBe('unauthenticated'));

    mockedAuthService.register.mockResolvedValueOnce({} as never);
    mockedAuthService.getMe.mockResolvedValueOnce(SAMPLE_USER);

    await act(async () => {
      await result.current.register({
        name: 'Ana Silva',
        username: 'ana.silva',
        email: 'ana@studywithus.app',
        password: 'Password1',
      });
    });

    expect(mockedSetOnboardingCompleted).toHaveBeenCalledWith(false);
    expect(result.current.isAuthenticated).toBe(true);
    expect(result.current.needsOnboarding).toBe(true);

    await act(async () => {
      await result.current.completeOnboarding();
    });

    expect(mockedSetOnboardingCompleted).toHaveBeenCalledWith(true);
    expect(result.current.needsOnboarding).toBe(false);
  });

  it('detects onboarding requirement accurately on loginWithOAuth', async () => {
    const { result } = renderHook(() => useAuth(), { wrapper });
    await waitFor(() => expect(result.current.status).toBe('unauthenticated'));

    // New OAuth user without profile details and onboarding not completed -> needsOnboarding=true
    mockedAuthService.loginWithOAuth.mockResolvedValueOnce({} as never);
    mockedAuthService.getMe.mockResolvedValueOnce(SAMPLE_USER);
    mockedGetOnboardingCompleted.mockResolvedValueOnce(false);

    await act(async () => {
      await result.current.loginWithOAuth('apple', { idToken: 'apple-token' });
    });
    expect(result.current.needsOnboarding).toBe(true);

    // Returning OAuth user with institution filled -> needsOnboarding=false
    mockedAuthService.loginWithOAuth.mockResolvedValueOnce({} as never);
    mockedAuthService.getMe.mockResolvedValueOnce({
      ...SAMPLE_USER,
      institution: 'USP',
    });
    mockedGetOnboardingCompleted.mockResolvedValueOnce(false);

    await act(async () => {
      await result.current.loginWithOAuth('google', { idToken: 'google-token' });
    });
    expect(result.current.needsOnboarding).toBe(false);

    // User without profile fields but onboarding already completed -> needsOnboarding=false
    mockedAuthService.loginWithOAuth.mockResolvedValueOnce({} as never);
    mockedAuthService.getMe.mockResolvedValueOnce(SAMPLE_USER);
    mockedGetOnboardingCompleted.mockResolvedValueOnce(true);

    await act(async () => {
      await result.current.loginWithOAuth('google', { idToken: 'google-token-2' });
    });
    expect(result.current.needsOnboarding).toBe(false);
  });

  it('forces logout when subscribeUnauthorized emits', async () => {
    await tokenStorage.setTokens('access-valid', 'refresh-valid');
    mockedAuthService.getMe.mockResolvedValueOnce(SAMPLE_USER);

    const { result } = renderHook(() => useAuth(), { wrapper });
    await waitFor(() => expect(result.current.status).toBe('authenticated'));

    expect(mockUnauthorizedListener).not.toBeNull();
    act(() => {
      mockUnauthorizedListener?.();
    });

    expect(result.current.status).toBe('unauthenticated');
    expect(result.current.user).toBeNull();
    expect(result.current.needsOnboarding).toBe(false);
  });

  it('stores and consumes pendingDeepLink once', async () => {
    const { result } = renderHook(() => useAuth(), { wrapper });
    await waitFor(() => expect(result.current.status).toBe('unauthenticated'));

    expect(result.current.pendingDeepLink).toBeNull();

    act(() => {
      result.current.setPendingDeepLink('/posts/123?commentId=456');
    });
    expect(result.current.pendingDeepLink).toBe('/posts/123?commentId=456');

    let consumed: string | null = null;
    act(() => {
      consumed = result.current.consumePendingDeepLink();
    });
    expect(consumed).toBe('/posts/123?commentId=456');
    expect(result.current.pendingDeepLink).toBeNull();
    let secondConsume: string | null = 'not-null';
    act(() => {
      secondConsume = result.current.consumePendingDeepLink();
    });
    expect(secondConsume).toBeNull();
  });

  it('logs out cleanly via authService.logout', async () => {
    await tokenStorage.setTokens('access-valid', 'refresh-valid');
    mockedAuthService.getMe.mockResolvedValueOnce(SAMPLE_USER);

    const { result } = renderHook(() => useAuth(), { wrapper });
    await waitFor(() => expect(result.current.status).toBe('authenticated'));

    await act(async () => {
      await result.current.logout();
    });

    expect(mockedAuthService.logout).toHaveBeenCalledTimes(1);
    expect(result.current.status).toBe('unauthenticated');
    expect(result.current.user).toBeNull();
  });
});

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import type {
  LoginCredentials,
  OAuthLoginRequest,
  OAuthProvider,
  RegisterData,
  UpdateUserData,
  User,
} from '@studywithus/shared/types';

import { getActiveTokenStorage, subscribeUnauthorized } from '@/services/api';
import * as authService from '@/services/authService';
import {
  getOnboardingCompleted,
  setOnboardingCompleted,
} from '@/services/secureStorage';

export type AuthStatus = 'loading' | 'authenticated' | 'unauthenticated';

export interface AuthContextValue {
  user: User | null;
  status: AuthStatus;
  isLoading: boolean;
  isAuthenticated: boolean;
  needsOnboarding: boolean;
  pendingDeepLink: string | null;
  login: (credentials: LoginCredentials) => Promise<User>;
  register: (data: RegisterData) => Promise<User>;
  loginWithOAuth: (
    provider: OAuthProvider,
    payload: OAuthLoginRequest
  ) => Promise<User>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<User>;
  updateProfile: (data: UpdateUserData) => Promise<User>;
  completeOnboarding: () => Promise<void>;
  skipOnboarding: () => Promise<void>;
  setPendingDeepLink: (route: string | null) => void;
  consumePendingDeepLink: () => string | null;
}

export const AuthContext = createContext<AuthContextValue | null>(null);

export interface AuthProviderProps {
  children: React.ReactNode;
}

export function AuthProvider({ children }: AuthProviderProps) {
  const [user, setUser] = useState<User | null>(null);
  const [status, setStatus] = useState<AuthStatus>('loading');
  const [needsOnboarding, setNeedsOnboarding] = useState(false);
  const [pendingDeepLink, setPendingDeepLinkState] = useState<string | null>(null);
  const pendingDeepLinkRef = useRef<string | null>(null);

  useEffect(() => {
    const unsubscribe = subscribeUnauthorized(() => {
      setUser(null);
      setStatus('unauthenticated');
      setNeedsOnboarding(false);
    });
    return unsubscribe;
  }, []);

  useEffect(() => {
    let cancelled = false;

    async function bootstrapSession() {
      const tokenStorage = getActiveTokenStorage();
      try {
        const [accessToken, refreshToken] = await Promise.all([
          tokenStorage.getAccessToken(),
          tokenStorage.getRefreshToken(),
        ]);

        if (!accessToken && !refreshToken) {
          if (!cancelled) {
            setUser(null);
            setStatus('unauthenticated');
            setNeedsOnboarding(false);
          }
          return;
        }

        const currentUser = await authService.getMe();
        if (!cancelled) {
          setUser(currentUser);
          setStatus('authenticated');
          // Returning restored sessions skip onboarding and land on the app tabs.
          setNeedsOnboarding(false);
        }
      } catch {
        await tokenStorage.clearTokens();
        if (!cancelled) {
          setUser(null);
          setStatus('unauthenticated');
          setNeedsOnboarding(false);
        }
      }
    }

    void bootstrapSession();

    return () => {
      cancelled = true;
    };
  }, []);

  const login = useCallback(async (credentials: LoginCredentials): Promise<User> => {
    try {
      await authService.login(credentials);
      const currentUser = await authService.getMe();
      setUser(currentUser);
      setNeedsOnboarding(false);
      setStatus('authenticated');
      return currentUser;
    } catch (error) {
      await getActiveTokenStorage().clearTokens();
      throw error;
    }
  }, []);

  const register = useCallback(async (data: RegisterData): Promise<User> => {
    try {
      await authService.register(data);
      const currentUser = await authService.getMe();
      await setOnboardingCompleted(false);
      setUser(currentUser);
      setNeedsOnboarding(true);
      setStatus('authenticated');
      return currentUser;
    } catch (error) {
      await getActiveTokenStorage().clearTokens();
      throw error;
    }
  }, []);

  const loginWithOAuth = useCallback(
    async (provider: OAuthProvider, payload: OAuthLoginRequest): Promise<User> => {
      try {
        await authService.loginWithOAuth(provider, payload);
        const currentUser = await authService.getMe();
        const completed = await getOnboardingCompleted();
        const shouldOnboard =
          !completed &&
          !currentUser.institution &&
          !currentUser.course &&
          !currentUser.studyGoal;
        setUser(currentUser);
        setNeedsOnboarding(shouldOnboard);
        setStatus('authenticated');
        return currentUser;
      } catch (error) {
        await getActiveTokenStorage().clearTokens();
        throw error;
      }
    },
    []
  );

  const logout = useCallback(async (): Promise<void> => {
    await authService.logout();
    setUser(null);
    setStatus('unauthenticated');
    setNeedsOnboarding(false);
  }, []);

  const refreshUser = useCallback(async (): Promise<User> => {
    const currentUser = await authService.getMe();
    setUser(currentUser);
    setStatus('authenticated');
    return currentUser;
  }, []);

  const updateProfile = useCallback(async (data: UpdateUserData): Promise<User> => {
    const updatedUser = await authService.updateMe(data);
    setUser(updatedUser);
    return updatedUser;
  }, []);

  const completeOnboarding = useCallback(async (): Promise<void> => {
    await setOnboardingCompleted(true);
    setNeedsOnboarding(false);
  }, []);

  const skipOnboarding = useCallback(async (): Promise<void> => {
    await setOnboardingCompleted(true);
    setNeedsOnboarding(false);
  }, []);

  const setPendingDeepLink = useCallback((route: string | null) => {
    pendingDeepLinkRef.current = route;
    setPendingDeepLinkState(route);
  }, []);

  const consumePendingDeepLink = useCallback((): string | null => {
    const route = pendingDeepLinkRef.current;
    pendingDeepLinkRef.current = null;
    setPendingDeepLinkState(null);
    return route;
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      status,
      isLoading: status === 'loading',
      isAuthenticated: status === 'authenticated',
      needsOnboarding,
      pendingDeepLink,
      login,
      register,
      loginWithOAuth,
      logout,
      refreshUser,
      updateProfile,
      completeOnboarding,
      skipOnboarding,
      setPendingDeepLink,
      consumePendingDeepLink,
    }),
    [
      completeOnboarding,
      consumePendingDeepLink,
      login,
      loginWithOAuth,
      logout,
      needsOnboarding,
      pendingDeepLink,
      refreshUser,
      register,
      setPendingDeepLink,
      skipOnboarding,
      status,
      updateProfile,
      user,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}

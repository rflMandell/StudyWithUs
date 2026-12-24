import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as AppleAuthentication from 'expo-apple-authentication';
import * as AuthSession from 'expo-auth-session';
import * as WebBrowser from 'expo-web-browser';
import { Platform } from 'react-native';
import type { AuthResponse, OAuthLoginRequest } from '@studywithus/shared';

import { loginWithOAuth } from '@/services/authService';

try {
  WebBrowser.maybeCompleteAuthSession();
} catch {
  // Ignore when invoked outside a browser redirect context.
}

const GOOGLE_DISCOVERY = {
  authorizationEndpoint: 'https://accounts.google.com/o/oauth2/v2/auth',
  tokenEndpoint: 'https://oauth2.googleapis.com/token',
} as const;

const APPLE_CANCEL_CODES = new Set(['ERR_REQUEST_CANCELED', 'ERR_CANCELED']);

export type SocialAuthResult =
  | { status: 'success'; response: AuthResponse }
  | { status: 'cancelled' };

export type AppleCredentialResult =
  | { status: 'success'; payload: OAuthLoginRequest }
  | { status: 'cancelled' };

export interface GoogleAuthConfig {
  clientId: string;
  isConfigured: boolean;
  redirectUri: string;
}

export interface UseGoogleSignInOptions {
  onSuccess?: (response: AuthResponse) => void | Promise<void>;
  onToken?: (idToken: string) => void | Promise<void>;
  onError?: (error: unknown) => void;
}

function getErrorCode(error: unknown): string | undefined {
  if (typeof error === 'object' && error !== null && 'code' in error) {
    const { code } = error as { code?: unknown };
    return typeof code === 'string' ? code : undefined;
  }
  return undefined;
}

export async function isAppleSignInAvailable(): Promise<boolean> {
  try {
    return await AppleAuthentication.isAvailableAsync();
  } catch {
    return false;
  }
}

export async function requestAppleCredential(): Promise<AppleCredentialResult> {
  try {
    const credential = await AppleAuthentication.signInAsync({
      requestedScopes: [
        AppleAuthentication.AppleAuthenticationScope.FULL_NAME,
        AppleAuthentication.AppleAuthenticationScope.EMAIL,
      ],
    });

    const identityToken = credential.identityToken?.trim();
    if (!identityToken) {
      throw new Error('Não foi possível obter o token de identidade da Apple.');
    }

    const nameParts = [credential.fullName?.givenName, credential.fullName?.familyName]
      .map((part) => part?.trim())
      .filter((part): part is string => Boolean(part));

    const name = nameParts.length > 0 ? nameParts.join(' ') : undefined;
    const payload: OAuthLoginRequest = name ? { idToken: identityToken, name } : { idToken: identityToken };

    return { status: 'success', payload };
  } catch (error) {
    const code = getErrorCode(error);
    if (code && APPLE_CANCEL_CODES.has(code)) {
      return { status: 'cancelled' };
    }
    throw error;
  }
}

export async function signInWithApple(): Promise<SocialAuthResult> {
  const credentialResult = await requestAppleCredential();
  if (credentialResult.status === 'cancelled') {
    return { status: 'cancelled' };
  }

  const response = await loginWithOAuth('apple', credentialResult.payload);
  return { status: 'success', response };
}

export function getGoogleAuthConfig(): GoogleAuthConfig {
  const webClientId = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID?.trim() ?? '';
  const iosClientId = process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID?.trim() ?? '';
  const androidClientId = process.env.EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID?.trim() ?? '';

  const platformClientId =
    Platform.OS === 'ios'
      ? iosClientId || webClientId
      : Platform.OS === 'android'
        ? androidClientId || webClientId
        : webClientId;

  const redirectUri = AuthSession.makeRedirectUri({
    scheme: 'studywithus',
    path: 'oauthredirect',
  });

  return {
    clientId: platformClientId,
    isConfigured: platformClientId.length > 0,
    redirectUri,
  };
}

export async function exchangeGoogleIdToken(idToken: string): Promise<AuthResponse> {
  const trimmedToken = idToken.trim();
  if (!trimmedToken) {
    throw new Error('Não foi possível obter o token de identidade do Google.');
  }

  return loginWithOAuth('google', { idToken: trimmedToken });
}

export function useGoogleSignIn(options?: UseGoogleSignInOptions) {
  const config = useMemo(() => getGoogleAuthConfig(), []);
  const [isLoading, setIsLoading] = useState(false);

  const onSuccessRef = useRef(options?.onSuccess);
  const onTokenRef = useRef(options?.onToken);
  const onErrorRef = useRef(options?.onError);
  const handledResponseRef = useRef<AuthSession.AuthSessionResult | null>(null);

  useEffect(() => {
    onSuccessRef.current = options?.onSuccess;
    onTokenRef.current = options?.onToken;
    onErrorRef.current = options?.onError;
  }, [options?.onError, options?.onSuccess, options?.onToken]);

  const [, response, promptAsync] = AuthSession.useAuthRequest(
    {
      responseType: AuthSession.ResponseType.IdToken,
      clientId: config.clientId || 'unconfigured',
      scopes: ['openid', 'profile', 'email'],
      redirectUri: config.redirectUri,
    },
    GOOGLE_DISCOVERY,
  );

  useEffect(() => {
    if (!response || handledResponseRef.current === response) {
      return;
    }

    handledResponseRef.current = response;

    if (response.type === 'error') {
      setIsLoading(false);
      onErrorRef.current?.(
        response.error ?? new Error('Não foi possível concluir o login com o Google.'),
      );
      return;
    }

    if (response.type !== 'success') {
      setIsLoading(false);
      return;
    }

    const idToken = response.params?.id_token?.trim();
    if (!idToken) {
      setIsLoading(false);
      onErrorRef.current?.(new Error('Não foi possível obter o token de identidade do Google.'));
      return;
    }

    let cancelled = false;

    async function completeGoogleSignIn(token: string) {
      setIsLoading(true);
      try {
        if (onTokenRef.current) {
          await onTokenRef.current(token);
        } else {
          const authResponse = await exchangeGoogleIdToken(token);
          if (!cancelled) {
            await onSuccessRef.current?.(authResponse);
          }
        }
      } catch (error) {
        if (!cancelled) {
          onErrorRef.current?.(error);
        }
      } finally {
        if (!cancelled) {
          setIsLoading(false);
        }
      }
    }

    void completeGoogleSignIn(idToken);

    return () => {
      cancelled = true;
    };
  }, [response]);

  const promptGoogleSignIn = useCallback(async () => {
    if (!config.isConfigured) {
      onErrorRef.current?.(
        new Error(
          'Google Sign-In não configurado neste ambiente. Defina EXPO_PUBLIC_GOOGLE_*_CLIENT_ID.',
        ),
      );
      return;
    }

    setIsLoading(true);
    try {
      const result = await promptAsync();
      if (result.type !== 'success') {
        setIsLoading(false);
      }
    } catch (error) {
      setIsLoading(false);
      onErrorRef.current?.(error);
    }
  }, [config.isConfigured, promptAsync]);

  return {
    promptGoogleSignIn,
    isLoading,
    isConfigured: config.isConfigured,
  };
}

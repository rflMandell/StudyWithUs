import React, { useCallback, useEffect, useState } from 'react';
import * as AppleAuthentication from 'expo-apple-authentication';
import { Platform, StyleSheet, View } from 'react-native';

import { Button, Text } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { extractApiError } from '@/services/authService';
import {
  isAppleSignInAvailable,
  requestAppleCredential,
  useGoogleSignIn,
} from '@/services/socialAuthService';
import { useTheme } from '@/theme';

export interface SocialAuthButtonsProps {
  mode?: 'login' | 'register';
  disabled?: boolean;
  onSuccess?: (user?: unknown) => void;
  onError?: (message: string) => void;
}

export function SocialAuthButtons({
  mode = 'login',
  disabled = false,
  onSuccess,
  onError,
}: SocialAuthButtonsProps) {
  const { colors, spacing, typography, isDark } = useTheme();
  const { loginWithOAuth } = useAuth();
  const [appleAvailable, setAppleAvailable] = useState(false);
  const [isAppleLoading, setIsAppleLoading] = useState(false);

  useEffect(() => {
    let cancelled = false;

    async function checkAppleAvailability() {
      const available = await isAppleSignInAvailable();
      if (!cancelled) {
        setAppleAvailable(available);
      }
    }

    void checkAppleAvailability();

    return () => {
      cancelled = true;
    };
  }, []);

  const handleGoogleToken = useCallback(
    async (idToken: string) => {
      const result = await loginWithOAuth('google', { idToken });
      onSuccess?.(result);
    },
    [loginWithOAuth, onSuccess],
  );

  const handleGoogleError = useCallback(
    (error: unknown) => {
      const parsed = extractApiError(error, 'Não foi possível entrar com o Google.');
      onError?.(parsed.message);
    },
    [onError],
  );

  const { promptGoogleSignIn, isLoading: isGoogleLoading } = useGoogleSignIn({
    onToken: handleGoogleToken,
    onError: handleGoogleError,
  });

  const isBusy = disabled || isGoogleLoading || isAppleLoading;

  const handleApplePress = useCallback(async () => {
    if (isBusy) {
      return;
    }

    setIsAppleLoading(true);
    try {
      const credentialResult = await requestAppleCredential();
      if (credentialResult.status === 'cancelled') {
        return;
      }

      const result = await loginWithOAuth('apple', credentialResult.payload);
      onSuccess?.(result);
    } catch (error) {
      const parsed = extractApiError(error, 'Não foi possível entrar com a Apple.');
      onError?.(parsed.message);
    } finally {
      setIsAppleLoading(false);
    }
  }, [isBusy, loginWithOAuth, onError, onSuccess]);

  const googleLabel = mode === 'register' ? 'Cadastrar com Google' : 'Continuar com Google';
  const appleFallbackLabel = mode === 'register' ? 'Cadastrar com Apple' : 'Continuar com Apple';

  return (
    <View style={[styles.container, { gap: spacing.md }]}>
      <View style={[styles.dividerRow, { gap: spacing.md }]}>
        <View style={[styles.hairline, { backgroundColor: colors.border }]} />
        <Text variant="caption" color={colors.textMuted}>
          ou continue com
        </Text>
        <View style={[styles.hairline, { backgroundColor: colors.border }]} />
      </View>

      <Button
        title={googleLabel}
        variant="secondary"
        size="lg"
        fullWidth
        loading={isGoogleLoading}
        disabled={isBusy}
        accessibilityRole="button"
        testID="google-auth-button"
        onPress={() => {
          void promptGoogleSignIn();
        }}
        leftIcon={
          <View
            style={[
              styles.googleBadge,
              {
                backgroundColor: colors.bgMain,
                borderColor: colors.borderStrong,
              },
            ]}
          >
            <Text
              style={{
                color: colors.primary,
                fontFamily: typography.families.sansBold,
                fontSize: typography.sizes.sm,
                lineHeight: typography.lineHeights.xs,
              }}
            >
              G
            </Text>
          </View>
        }
      />

      {appleAvailable ? (
        Platform.OS === 'ios' ? (
          <View
            style={[styles.appleWrapper, isBusy ? styles.disabled : null]}
            pointerEvents={isBusy ? 'none' : 'auto'}
          >
            <AppleAuthentication.AppleAuthenticationButton
              buttonType={
                mode === 'register'
                  ? AppleAuthentication.AppleAuthenticationButtonType.SIGN_UP
                  : AppleAuthentication.AppleAuthenticationButtonType.SIGN_IN
              }
              buttonStyle={
                isDark
                  ? AppleAuthentication.AppleAuthenticationButtonStyle.WHITE
                  : AppleAuthentication.AppleAuthenticationButtonStyle.BLACK
              }
              cornerRadius={14}
              style={styles.appleButton}
              testID="apple-auth-button"
              onPress={() => {
                void handleApplePress();
              }}
            />
          </View>
        ) : (
          <Button
            title={appleFallbackLabel}
            variant="secondary"
            size="lg"
            fullWidth
            loading={isAppleLoading}
            disabled={isBusy}
            accessibilityRole="button"
            testID="apple-auth-button"
            onPress={() => {
              void handleApplePress();
            }}
          />
        )
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    width: '100%',
  },
  dividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  hairline: {
    flex: 1,
    height: StyleSheet.hairlineWidth,
  },
  googleBadge: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  appleWrapper: {
    width: '100%',
  },
  appleButton: {
    width: '100%',
    height: 48,
  },
  disabled: {
    opacity: 0.55,
  },
});

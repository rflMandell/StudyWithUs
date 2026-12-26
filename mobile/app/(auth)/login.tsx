import React, { useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  View,
} from 'react-native';
import { useRouter, type Href } from 'expo-router';
import { validateTotpCode } from '@studywithus/shared/utils';
import { AlertCircle, Eye, EyeOff, ShieldCheck } from 'lucide-react-native';

import { SocialAuthButtons } from '@/components/SocialAuthButtons';
import {
  Badge,
  Button,
  Card,
  Input,
  ScreenContainer,
  Text,
} from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { extractApiError } from '@/services/authService';
import { useTheme } from '@/theme';

export default function LoginScreen() {
  const router = useRouter();
  const { login } = useAuth();
  const { colors, radii, spacing, typography } = useTheme();

  const [usernameOrEmail, setUsernameOrEmail] = useState('');
  const [password, setPassword] = useState('');
  const [totpCode, setTotpCode] = useState('');
  const [requiresTotp, setRequiresTotp] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleSubmit = async () => {
    setErrorMessage(null);

    const trimmedIdentifier = usernameOrEmail.trim();
    if (!trimmedIdentifier || !password) {
      setErrorMessage('Por favor, informe usuário/e-mail e senha.');
      return;
    }

    if (requiresTotp) {
      const totpValidation = validateTotpCode(totpCode);
      if (!totpValidation.valid) {
        setErrorMessage(totpValidation.error ?? 'Informe o código de 6 dígitos.');
        return;
      }
    }

    setSubmitting(true);
    try {
      await login({
        usernameOrEmail: trimmedIdentifier,
        password,
        ...(requiresTotp ? { totpCode: totpCode.replace(/\s+/g, '') } : {}),
      });
    } catch (error) {
      const parsed = extractApiError(error);
      if (parsed.code === 'TOTP_REQUIRED' || parsed.code === 'INVALID_TOTP_CODE') {
        setRequiresTotp(true);
      }
      setErrorMessage(parsed.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <KeyboardAvoidingView
      testID="login-screen"
      style={[styles.flex, { backgroundColor: colors.bgMain }]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScreenContainer contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', gap: spacing.xl }}>
        <View style={{ gap: spacing.sm }}>
          <Badge label="StudyWithUs" variant="primary" />
          <Text variant="display">Entrar na sua conta</Text>
          <Text variant="bodyMuted">
            Continue sua jornada de estudos e acompanhe suas comunidades.
          </Text>
        </View>

        {errorMessage ? (
          <View
            accessibilityRole="alert"
            testID="login-error"
            style={[
              styles.alertBox,
              {
                backgroundColor: colors.dangerLight,
                borderColor: colors.dangerBorder,
                borderRadius: radii.md,
                padding: spacing.md,
                gap: spacing.sm,
              },
            ]}
          >
            <AlertCircle size={18} color={colors.dangerText} />
            <Text
              variant="bodyMuted"
              color={colors.dangerText}
              style={{ flex: 1 }}
            >
              {errorMessage}
            </Text>
          </View>
        ) : null}

        <View style={{ gap: spacing.md }}>
          <Input
            label="Usuário ou e-mail"
            placeholder="voce@studywithus.com"
            value={usernameOrEmail}
            onChangeText={(text) => {
              setUsernameOrEmail(text);
              if (errorMessage) {
                setErrorMessage(null);
              }
            }}
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="username"
            keyboardType="email-address"
            returnKeyType="next"
            editable={!submitting}
            testID="login-username-input"
          />

          <View>
            <Text variant="label" style={{ marginBottom: spacing.xs + 2 }}>
              Senha
            </Text>
            <View style={styles.passwordFieldWrapper}>
              <Input
                placeholder="Sua senha"
                accessibilityLabel="Senha"
                value={password}
                onChangeText={(text) => {
                  setPassword(text);
                  if (errorMessage) {
                    setErrorMessage(null);
                  }
                }}
                secureTextEntry={!showPassword}
                autoCapitalize="none"
                autoCorrect={false}
                autoComplete="password"
                returnKeyType={requiresTotp ? 'next' : 'done'}
                editable={!submitting}
                onSubmitEditing={() => {
                  if (!requiresTotp) {
                    void handleSubmit();
                  }
                }}
                style={{ paddingRight: 48 }}
                testID="login-password-input"
              />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
                hitSlop={8}
                onPress={() => setShowPassword((prev) => !prev)}
                style={styles.passwordToggle}
                testID="login-toggle-password"
              >
                {showPassword ? (
                  <EyeOff size={20} color={colors.textMuted} />
                ) : (
                  <Eye size={20} color={colors.textMuted} />
                )}
              </Pressable>
            </View>
          </View>

          {requiresTotp ? (
            <Card
              testID="login-totp-card"
              variant="secondary"
              style={{
                backgroundColor: colors.primaryLight,
                borderColor: colors.borderStrong,
                gap: spacing.md,
              }}
            >
              <View style={[styles.totpHeader, { gap: spacing.sm }]}>
                <View
                  style={[
                    styles.totpIconBadge,
                    {
                      backgroundColor: colors.bgCard,
                      borderColor: colors.borderStrong,
                      borderRadius: radii.pill,
                    },
                  ]}
                >
                  <ShieldCheck size={18} color={colors.primary} />
                </View>
                <View style={styles.flex}>
                  <Text variant="label">Verificação em duas etapas</Text>
                  <Text variant="caption">
                    Abra seu aplicativo autenticador e digite o código de 6 dígitos.
                  </Text>
                </View>
              </View>

              <Input
                label="Código 2FA (TOTP)"
                placeholder="000000"
                value={totpCode}
                onChangeText={(text) => {
                  setTotpCode(text.replace(/\D/g, '').slice(0, 6));
                  if (errorMessage) {
                    setErrorMessage(null);
                  }
                }}
                keyboardType="number-pad"
                maxLength={6}
                autoComplete="one-time-code"
                returnKeyType="done"
                editable={!submitting}
                onSubmitEditing={() => {
                  void handleSubmit();
                }}
                testID="login-totp-input"
              />

              <Pressable
                accessibilityRole="link"
                hitSlop={6}
                onPress={() => router.push('/security/two-factor?mode=recovery' as Href)}
                style={styles.inlineLink}
                testID="login-totp-recovery-link"
              >
                <Text
                  variant="caption"
                  color={colors.primary}
                  style={{ fontFamily: typography.families.sansSemiBold }}
                >
                  Problemas com o código 2FA?
                </Text>
              </Pressable>
            </Card>
          ) : null}

          <Button
            title={requiresTotp ? 'Verificar e entrar' : 'Entrar'}
            variant="primary"
            size="lg"
            fullWidth
            loading={submitting}
            onPress={() => {
              void handleSubmit();
            }}
            style={{ marginTop: spacing.xs }}
            testID="login-submit-button"
          />
        </View>

        <SocialAuthButtons
          mode="login"
          disabled={submitting}
          onError={(msg) => setErrorMessage(msg)}
        />

        <View style={[styles.footer, { gap: spacing.sm }]}>
          <View style={styles.footerRow}>
            <Text variant="bodyMuted">Não tem uma conta? </Text>
            <Pressable
              accessibilityRole="link"
              hitSlop={6}
              onPress={() => router.push('/(auth)/register' as Href)}
              testID="login-register-link"
            >
              <Text
                variant="label"
                color={colors.primary}
              >
                Criar conta
              </Text>
            </Pressable>
          </View>

          <Pressable
            accessibilityRole="link"
            hitSlop={6}
            onPress={() => router.push('/security/two-factor?mode=recovery' as Href)}
            testID="login-recovery-link"
          >
            <Text variant="caption" color={colors.textMuted}>
              Recuperação / Ajuda 2FA
            </Text>
          </Pressable>
        </View>
      </ScreenContainer>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  alertBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    borderWidth: 1,
  },
  passwordFieldWrapper: {
    position: 'relative',
    justifyContent: 'center',
  },
  passwordToggle: {
    position: 'absolute',
    right: 0,
    top: 0,
    height: 46,
    width: 46,
    alignItems: 'center',
    justifyContent: 'center',
  },
  totpHeader: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  totpIconBadge: {
    width: 36,
    height: 36,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  inlineLink: {
    alignSelf: 'flex-start',
  },
  footer: {
    alignItems: 'center',
    paddingTop: 4,
  },
  footerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
});

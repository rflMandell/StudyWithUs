import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  View,
} from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import type { TwoFactorSetupResponse } from '@studywithus/shared/types';
import { validateTotpCode } from '@studywithus/shared/utils';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Clock,
  Copy,
  Info,
  KeyRound,
  LifeBuoy,
  ShieldCheck,
  Smartphone,
} from 'lucide-react-native';

import {
  Badge,
  Button,
  Card,
  Input,
  ScreenContainer,
  Text,
} from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import {
  disableTwoFactor,
  extractApiError,
  getTwoFactorSession,
  isTwoFactorRole,
  setupTwoFactor,
  verifyTwoFactor,
} from '@/services/authService';
import { useTheme } from '@/theme';

export default function TwoFactorScreen() {
  const router = useRouter();
  const { mode } = useLocalSearchParams<{ mode?: string }>();
  const { user, isAuthenticated } = useAuth();
  const { colors, radii, spacing, typography } = useTheme();

  const isRecoveryMode = mode === 'recovery' || !isAuthenticated;
  const eligibleForTwoFactor = isTwoFactorRole(user?.globalRole);

  const [loading, setLoading] = useState(!isRecoveryMode && eligibleForTwoFactor);
  const [totpEnabled, setTotpEnabled] = useState(false);
  const [setupData, setSetupData] = useState<TwoFactorSetupResponse | null>(null);
  const [verifyCode, setVerifyCode] = useState('');
  const [disableCode, setDisableCode] = useState('');
  const [copied, setCopied] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  useEffect(() => {
    if (isRecoveryMode || !eligibleForTwoFactor) {
      setLoading(false);
      return;
    }

    let cancelled = false;

    async function loadSession() {
      setLoading(true);
      setErrorMessage(null);
      try {
        const session = await getTwoFactorSession();
        if (!cancelled) {
          setTotpEnabled(session.totpEnabled);
        }
      } catch (error) {
        if (!cancelled) {
          const parsed = extractApiError(
            error,
            'Não foi possível carregar o status do 2FA.',
          );
          setErrorMessage(parsed.message);
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    void loadSession();

    return () => {
      cancelled = true;
    };
  }, [eligibleForTwoFactor, isRecoveryMode]);

  const handleBack = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace((isAuthenticated ? '/(tabs)/settings' : '/(auth)/login') as Href);
    }
  };

  const handleSetup = async () => {
    setErrorMessage(null);
    setSuccessMessage(null);
    setCopied(false);
    setActionLoading(true);
    try {
      const response = await setupTwoFactor();
      setSetupData(response);
      setVerifyCode('');
    } catch (error) {
      const parsed = extractApiError(
        error,
        'Não foi possível gerar a chave 2FA.',
      );
      setErrorMessage(parsed.message);
    } finally {
      setActionLoading(false);
    }
  };

  const handleCopySecret = async () => {
    if (!setupData?.secret) {
      return;
    }
    await Clipboard.setStringAsync(setupData.secret);
    setCopied(true);
    setSuccessMessage('Chave copiada para a área de transferência.');
  };

  const handleVerify = async () => {
    setErrorMessage(null);
    setSuccessMessage(null);

    const validation = validateTotpCode(verifyCode);
    if (!validation.valid) {
      setErrorMessage(validation.error ?? 'Informe o código de 6 dígitos.');
      return;
    }

    setActionLoading(true);
    try {
      await verifyTwoFactor(verifyCode.replace(/\s+/g, ''));
      setTotpEnabled(true);
      setSetupData(null);
      setVerifyCode('');
      setCopied(false);
      setSuccessMessage('Autenticação em duas etapas ativada com sucesso!');
    } catch (error) {
      const parsed = extractApiError(
        error,
        'Não foi possível validar o código 2FA.',
      );
      setErrorMessage(parsed.message);
    } finally {
      setActionLoading(false);
    }
  };

  const handleDisable = async () => {
    setErrorMessage(null);
    setSuccessMessage(null);

    const validation = validateTotpCode(disableCode);
    if (!validation.valid) {
      setErrorMessage(validation.error ?? 'Informe o código de 6 dígitos.');
      return;
    }

    setActionLoading(true);
    try {
      await disableTwoFactor(disableCode.replace(/\s+/g, ''));
      setTotpEnabled(false);
      setSetupData(null);
      setDisableCode('');
      setCopied(false);
      setSuccessMessage('Autenticação em duas etapas desativada.');
    } catch (error) {
      const parsed = extractApiError(
        error,
        'Não foi possível desativar o 2FA.',
      );
      setErrorMessage(parsed.message);
    } finally {
      setActionLoading(false);
    }
  };

  const recoveryChecklist = [
    {
      icon: Clock,
      title: '1. Confira o relógio do aparelho',
      description:
        'Ative o ajuste automático de data e hora. Códigos TOTP expiram a cada 30 segundos e dependem da sincronia do relógio.',
    },
    {
      icon: Smartphone,
      title: '2. Use o aplicativo autenticador correto',
      description:
        'Verifique Google Authenticator, 1Password, Authy ou outro app vinculado à sua conta StudyWithUs.',
    },
    {
      icon: LifeBuoy,
      title: '3. Perdeu acesso ao autenticador?',
      description:
        'Entre em contato com o suporte ou um administrador para solicitar uma redefinição segura do 2FA.',
    },
  ];

  return (
    <KeyboardAvoidingView
      style={[styles.flex, { backgroundColor: colors.bgMain }]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScreenContainer contentContainerStyle={{ flexGrow: 1, gap: spacing.lg }}>
        <View style={styles.headerRow}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Voltar"
            hitSlop={8}
            onPress={handleBack}
            style={[
              styles.backButton,
              {
                backgroundColor: colors.bgSecondary,
                borderColor: colors.border,
                borderRadius: radii.md,
              },
            ]}
            testID="two-factor-back-button"
          >
            <ArrowLeft size={20} color={colors.textMain} />
          </Pressable>
        </View>

        {isRecoveryMode ? (
          <View style={{ flex: 1, gap: spacing.lg }}>
            <View style={{ gap: spacing.sm }}>
              <Badge label="Segurança • TOTP" variant="primary" />
              <Text variant="h1">Ajuda e recuperação 2FA</Text>
              <Text variant="bodyMuted">
                O StudyWithUs utiliza códigos temporários padrão RFC 6238 (TOTP) de 6 dígitos renovados a cada 30 segundos.
              </Text>
            </View>

            <View style={{ gap: spacing.md }}>
              {recoveryChecklist.map((item) => {
                const Icon = item.icon;
                return (
                  <Card
                    key={item.title}
                    variant="secondary"
                    style={[styles.checklistCard, { gap: spacing.md }]}
                  >
                    <View
                      style={[
                        styles.iconBadge,
                        {
                          backgroundColor: colors.primaryLight,
                          borderColor: colors.borderStrong,
                          borderRadius: radii.md,
                        },
                      ]}
                    >
                      <Icon size={20} color={colors.primary} />
                    </View>
                    <View style={styles.flex}>
                      <Text variant="label">{item.title}</Text>
                      <Text variant="bodyMuted" style={{ marginTop: 2 }}>
                        {item.description}
                      </Text>
                    </View>
                  </Card>
                );
              })}
            </View>

            <View
              style={[
                styles.noteBox,
                {
                  backgroundColor: colors.warningLight,
                  borderColor: colors.warningBorder,
                  borderRadius: radii.md,
                  padding: spacing.md,
                  gap: spacing.sm,
                },
              ]}
            >
              <Info size={18} color={colors.warningText} />
              <Text variant="caption" color={colors.warningText} style={styles.flex}>
                Observação: códigos de backup (recovery codes) não são emitidos automaticamente pelo backend atual. Caso perca o dispositivo autenticador, procure o suporte ou um administrador.
              </Text>
            </View>

            <View style={styles.footerSpacer}>
              <Button
                title="Voltar para o login"
                variant="primary"
                size="lg"
                fullWidth
                onPress={() => router.replace('/(auth)/login' as Href)}
                testID="two-factor-go-login-button"
              />
            </View>
          </View>
        ) : !eligibleForTwoFactor ? (
          <View style={{ flex: 1, gap: spacing.lg }}>
            <View style={{ gap: spacing.sm }}>
              <Badge label="Não aplicável ao seu perfil" variant="neutral" />
              <Text variant="h1">Autenticação em duas etapas</Text>
              <Text variant="bodyMuted">
                Veja como a proteção 2FA se aplica à sua conta StudyWithUs.
              </Text>
            </View>

            <Card variant="secondary" style={{ gap: spacing.md }}>
              <View style={[styles.checklistCard, { gap: spacing.md }]}>
                <View
                  style={[
                    styles.iconBadge,
                    {
                      backgroundColor: colors.primaryLight,
                      borderColor: colors.borderStrong,
                      borderRadius: radii.md,
                    },
                  ]}
                >
                  <ShieldCheck size={20} color={colors.primary} />
                </View>
                <View style={styles.flex}>
                  <Text variant="label">Reservado para contas administrativas</Text>
                  <Text variant="bodyMuted" style={{ marginTop: 2 }}>
                    No backend atual do StudyWithUs, a autenticação em duas etapas (2FA/TOTP) está disponível apenas para contas ADMIN e SUPER_ADMIN.
                  </Text>
                </View>
              </View>

              <View
                style={[
                  styles.tipDivider,
                  { borderTopColor: colors.border, paddingTop: spacing.md, gap: spacing.xs },
                ]}
              >
                <Text variant="label">Como manter sua conta protegida</Text>
                <Text variant="bodyMuted">
                  • Use uma senha forte e exclusiva com letras e números.
                </Text>
                <Text variant="bodyMuted">
                  • Ative o bloqueio por biometria nas configurações do app.
                </Text>
                <Text variant="bodyMuted">
                  • Evite compartilhar suas credenciais em dispositivos públicos.
                </Text>
              </View>
            </Card>

            <View style={styles.footerSpacer}>
              <Button
                title="Ir para Ajustes"
                variant="primary"
                size="lg"
                fullWidth
                onPress={() => router.replace('/(tabs)/settings' as Href)}
                testID="two-factor-go-settings-button"
              />
            </View>
          </View>
        ) : (
          <View style={{ flex: 1, gap: spacing.lg }}>
            <View style={{ gap: spacing.sm }}>
              <Text variant="h1">Autenticação em duas etapas</Text>
              <Text variant="bodyMuted">
                Gerencie a proteção TOTP da sua conta administrativa.
              </Text>
            </View>

            {errorMessage ? (
              <View
                accessibilityRole="alert"
                testID="two-factor-error"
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
                  style={styles.flex}
                >
                  {errorMessage}
                </Text>
              </View>
            ) : null}

            {successMessage ? (
              <View
                role="status"
                accessibilityLiveRegion="polite"
                testID="two-factor-success"
                style={[
                  styles.alertBox,
                  {
                    backgroundColor: colors.successLight,
                    borderColor: colors.success,
                    borderRadius: radii.md,
                    padding: spacing.md,
                    gap: spacing.sm,
                  },
                ]}
              >
                <CheckCircle2 size={18} color={colors.success} />
                <Text
                  variant="bodyMuted"
                  color={colors.success}
                  style={styles.flex}
                >
                  {successMessage}
                </Text>
              </View>
            ) : null}

            {loading ? (
              <Card
                variant="secondary"
                style={{ alignItems: 'center', justifyContent: 'center', paddingVertical: spacing['3xl'], gap: spacing.md }}
              >
                <ActivityIndicator size="large" color={colors.primary} />
                <Text variant="bodyMuted">Carregando status de segurança...</Text>
              </Card>
            ) : totpEnabled ? (
              <Card variant="secondary" style={{ gap: spacing.md }}>
                <Badge
                  label="2FA Ativo"
                  variant="success"
                  icon={<CheckCircle2 size={14} color={colors.success} />}
                />
                <Text variant="bodyMuted">
                  Sua conta está protegida por verificação em duas etapas. Para desativar, confirme com o código de 6 dígitos atual do seu autenticador.
                </Text>

                <Input
                  label="Confirme com o código atual"
                  placeholder="000000"
                  value={disableCode}
                  onChangeText={(text) => {
                    setDisableCode(text.replace(/\D/g, '').slice(0, 6));
                    if (errorMessage) setErrorMessage(null);
                  }}
                  keyboardType="number-pad"
                  maxLength={6}
                  autoComplete="one-time-code"
                  editable={!actionLoading}
                  testID="two-factor-disable-input"
                />

                <Button
                  title="Desativar 2FA"
                  variant="danger"
                  size="lg"
                  fullWidth
                  loading={actionLoading}
                  onPress={() => {
                    void handleDisable();
                  }}
                  testID="two-factor-disable-button"
                />
              </Card>
            ) : (
              <View style={{ gap: spacing.md }}>
                <Card variant="secondary" style={{ gap: spacing.md }}>
                  <Badge label="2FA Desativado" variant="warning" />
                  <Text variant="bodyMuted">
                    Ative a verificação em duas etapas (TOTP) para exigir um código de 6 dígitos ao entrar na sua conta.
                  </Text>

                  {!setupData ? (
                    <Button
                      title="Gerar chave 2FA (TOTP)"
                      variant="primary"
                      size="lg"
                      fullWidth
                      loading={actionLoading}
                      onPress={() => {
                        void handleSetup();
                      }}
                      leftIcon={<KeyRound size={18} color={colors.textInverse} />}
                      testID="two-factor-setup-button"
                    />
                  ) : null}
                </Card>

                {setupData ? (
                  <Card variant="default" style={{ gap: spacing.md }}>
                    <Text variant="label">1. Adicione a chave no seu autenticador</Text>

                    <View
                      style={[
                        styles.codeBox,
                        {
                          backgroundColor: colors.bgSecondary,
                          borderColor: colors.borderStrong,
                          borderRadius: radii.md,
                          padding: spacing.md,
                          gap: spacing.xs,
                        },
                      ]}
                    >
                      <Text variant="caption">Chave secreta (Base32)</Text>
                      <Text
                        selectable
                        testID="two-factor-secret"
                        style={{
                          fontFamily: typography.families.sansBold,
                          fontSize: typography.sizes.base,
                          color: colors.textMain,
                          letterSpacing: 1.2,
                        }}
                      >
                        {setupData.secret}
                      </Text>
                    </View>

                    <Button
                      title={copied ? 'Chave copiada!' : 'Copiar chave'}
                      variant="secondary"
                      size="md"
                      fullWidth
                      disabled={actionLoading}
                      onPress={() => {
                        void handleCopySecret();
                      }}
                      leftIcon={<Copy size={16} color={colors.textMain} />}
                      testID="two-factor-copy-button"
                    />

                    <View
                      style={[
                        styles.codeBox,
                        {
                          backgroundColor: colors.bgSecondary,
                          borderColor: colors.border,
                          borderRadius: radii.md,
                          padding: spacing.md,
                          gap: spacing.xs,
                        },
                      ]}
                    >
                      <Text variant="caption">URI otpauth://</Text>
                      <Text
                        selectable
                        variant="caption"
                        color={colors.textMuted}
                        testID="two-factor-uri"
                      >
                        {setupData.otpAuthUri}
                      </Text>
                    </View>

                    <Text variant="label" style={{ marginTop: spacing.xs }}>
                      2. Confirme com o código gerado
                    </Text>

                    <Input
                      label="Código de verificação (6 dígitos)"
                      placeholder="000000"
                      value={verifyCode}
                      onChangeText={(text) => {
                        setVerifyCode(text.replace(/\D/g, '').slice(0, 6));
                        if (errorMessage) setErrorMessage(null);
                      }}
                      keyboardType="number-pad"
                      maxLength={6}
                      autoComplete="one-time-code"
                      editable={!actionLoading}
                      testID="two-factor-verify-input"
                    />

                    <Button
                      title="Verificar e ativar 2FA"
                      variant="primary"
                      size="lg"
                      fullWidth
                      loading={actionLoading}
                      onPress={() => {
                        void handleVerify();
                      }}
                      testID="two-factor-verify-button"
                    />
                  </Card>
                ) : null}
              </View>
            )}
          </View>
        )}
      </ScreenContainer>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  backButton: {
    width: 40,
    height: 40,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checklistCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  iconBadge: {
    width: 40,
    height: 40,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  alertBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    borderWidth: 1,
  },
  noteBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    borderWidth: 1,
  },
  tipDivider: {
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  codeBox: {
    borderWidth: 1,
  },
  footerSpacer: {
    marginTop: 'auto',
    paddingTop: 8,
  },
});

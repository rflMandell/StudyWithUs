import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Switch, View } from 'react-native';
import { type Href, useRouter } from 'expo-router';
import {
  Bell,
  ChevronRight,
  Eye,
  FileText,
  Fingerprint,
  KeyRound,
  Lock,
  LogOut,
  Monitor,
  Moon,
  ScanFace,
  Settings,
  ShieldCheck,
  Sun,
} from 'lucide-react-native';
import type { NotificationPreferences } from '@studywithus/shared/types';

import {
  AccountLifecycleCard,
  LegalPoliciesModal,
  LocalRemindersCard,
  WidgetsPreviewCard,
} from '@/components/settings';
import { SubscriptionSettingsCard } from '@/components/subscription';
import { Badge, Button, Card, Input, ScreenContainer, Text } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { useBiometric } from '@/context/BiometricContext';
import { useSubscription } from '@/context/SubscriptionContext';
import { extractApiError, isTwoFactorRole } from '@/services/authService';
import {
  getNotificationPreferences,
  updateNotificationPreferences,
} from '@/services/notificationService';
import { cancelAllStudyReminders } from '@/services/studyReminderService';
import {
  changeAccountPassword,
  updateAccountPrivacy,
} from '@/services/userAccountService';
import { appStorage } from '@/storage/localStorage';
import { useTheme, type ThemeMode } from '@/theme';

const THEME_OPTIONS: { mode: ThemeMode; label: string }[] = [
  { mode: 'light', label: 'Claro' },
  { mode: 'dark', label: 'Escuro' },
  { mode: 'system', label: 'Sistema' },
];

type BooleanPrefKey =
  | 'commentsEnabled'
  | 'likesEnabled'
  | 'followsEnabled'
  | 'rankingEnabled'
  | 'challengeEnabled'
  | 'invitationEnabled'
  | 'reminderEnabled'
  | 'streakEnabled';

const DEFAULT_PREFS: Record<BooleanPrefKey, boolean> = {
  commentsEnabled: true,
  likesEnabled: true,
  followsEnabled: true,
  rankingEnabled: true,
  challengeEnabled: true,
  invitationEnabled: true,
  reminderEnabled: true,
  streakEnabled: true,
};

const NOTIFICATION_PREF_ITEMS: Array<{
  key: BooleanPrefKey;
  label: string;
  description: string;
}> = [
  {
    key: 'commentsEnabled',
    label: 'Comentários',
    description: 'Avisos quando alguém comentar nos seus check-ins.',
  },
  {
    key: 'likesEnabled',
    label: 'Curtidas',
    description: 'Avisos quando alguém curtir seus check-ins ou comentários.',
  },
  {
    key: 'followsEnabled',
    label: 'Seguidores',
    description: 'Novos seguidores e solicitações para seguir seu perfil.',
  },
  {
    key: 'rankingEnabled',
    label: 'Rankings e ligas',
    description: 'Mudanças de posição nos rankings e resultados de liga.',
  },
  {
    key: 'challengeEnabled',
    label: 'Desafios',
    description: 'Novos desafios, prazos e metas concluídas.',
  },
  {
    key: 'invitationEnabled',
    label: 'Convites',
    description: 'Convites para entrar em comunidades de estudo.',
  },
  {
    key: 'reminderEnabled',
    label: 'Lembretes de estudo',
    description: 'Avisos periódicos para manter sua rotina em dia.',
  },
  {
    key: 'streakEnabled',
    label: 'Sequência (streak)',
    description: 'Alertas para proteger sua ofensiva diária.',
  },
];

export default function SettingsScreen() {
  const router = useRouter();
  const { user, logout, refreshUser } = useAuth();
  const { isPremium, openManageSubscription } = useSubscription();
  const {
    capability,
    isEnabled,
    isAuthenticating,
    error: biometricError,
    enableBiometric,
    disableBiometric,
    clearError,
  } = useBiometric();
  const { theme, resolvedTheme, colors, radii, spacing, setTheme } = useTheme();

  const [biometricStatus, setBiometricStatus] = useState<string | null>(null);
  const [loggingOut, setLoggingOut] = useState(false);

  // Password state
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordLoading, setPasswordLoading] = useState(false);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [passwordSuccess, setPasswordSuccess] = useState<string | null>(null);

  // Privacy state
  const [isPrivateState, setIsPrivateState] = useState<boolean>(
    Boolean(user?.isPrivate),
  );
  const [privacyLoading, setPrivacyLoading] = useState(false);
  const [privacyError, setPrivacyError] = useState<string | null>(null);
  const [privacySuccess, setPrivacySuccess] = useState<string | null>(null);

  // Notification preferences state
  const [prefs, setPrefs] = useState<Record<BooleanPrefKey, boolean>>(DEFAULT_PREFS);
  const [prefsSaving, setPrefsSaving] = useState(false);
  const [prefsError, setPrefsError] = useState<string | null>(null);
  const [prefsSuccess, setPrefsSuccess] = useState<string | null>(null);

  // Legal modal state
  const [legalModalVisible, setLegalModalVisible] = useState(false);

  useEffect(() => {
    setIsPrivateState(Boolean(user?.isPrivate));
  }, [user?.isPrivate]);

  useEffect(() => {
    let active = true;

    async function loadPreferences() {
      try {
        const data: NotificationPreferences = await getNotificationPreferences();
        if (!active || !data) {
          return;
        }
        setPrefs({
          commentsEnabled: data.commentsEnabled ?? true,
          likesEnabled: data.likesEnabled ?? true,
          followsEnabled: data.followsEnabled ?? true,
          rankingEnabled: data.rankingEnabled ?? true,
          challengeEnabled: data.challengeEnabled ?? true,
          invitationEnabled: data.invitationEnabled ?? true,
          reminderEnabled: data.reminderEnabled ?? true,
          streakEnabled: data.streakEnabled ?? true,
        });
      } catch {
        // Silent catch keeps SettingsScreen resilient in offline/legacy test contexts.
      }
    }

    void loadPreferences();

    return () => {
      active = false;
    };
  }, []);

  const renderThemeIcon = (mode: ThemeMode, color: string) => {
    if (mode === 'light') {
      return <Sun size={15} color={color} />;
    }
    if (mode === 'dark') {
      return <Moon size={15} color={color} />;
    }
    return <Monitor size={15} color={color} />;
  };

  const BiometricIcon =
    capability.biometryType === 'face'
      ? ScanFace
      : capability.biometryType === 'fingerprint'
        ? Fingerprint
        : ShieldCheck;

  const biometricSubtitle = capability.isAvailable
    ? isEnabled
      ? 'Ativo ao retornar para o aplicativo'
      : 'Disponível neste dispositivo'
    : capability.hasHardware && !capability.isEnrolled
      ? 'Configure a biometria nas definições do dispositivo'
      : 'Biometria indisponível neste dispositivo';

  const handleToggleBiometric = async (nextValue: boolean) => {
    clearError();
    setBiometricStatus(null);

    if (nextValue) {
      const enabled = await enableBiometric();
      if (enabled) {
        setBiometricStatus(`Bloqueio por ${capability.label} ativado.`);
      }
      return;
    }

    await disableBiometric();
    setBiometricStatus(`Bloqueio por ${capability.label} desativado.`);
  };

  const handleChangePassword = async () => {
    if (passwordLoading) {
      return;
    }
    setPasswordError(null);
    setPasswordSuccess(null);

    if (!currentPassword) {
      setPasswordError('Informe sua senha atual.');
      return;
    }
    if (newPassword.length < 8) {
      setPasswordError('A nova senha deve ter pelo menos 8 caracteres.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordError('A nova senha e a confirmação não coincidem.');
      return;
    }

    setPasswordLoading(true);
    try {
      await changeAccountPassword({
        currentPassword,
        newPassword,
        confirmPassword,
      });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setPasswordSuccess('Senha alterada com sucesso!');
    } catch (err) {
      const extracted = extractApiError(
        err,
        'Não foi possível alterar a senha.',
      );
      setPasswordError(extracted.message);
    } finally {
      setPasswordLoading(false);
    }
  };

  const handleChangePrivacy = async (nextIsPrivate: boolean) => {
    if (privacyLoading || nextIsPrivate === isPrivateState) {
      return;
    }
    setPrivacyLoading(true);
    setPrivacyError(null);
    setPrivacySuccess(null);

    try {
      await updateAccountPrivacy(nextIsPrivate);
      setIsPrivateState(nextIsPrivate);
      setPrivacySuccess(
        nextIsPrivate
          ? 'Sua conta agora é Privada.'
          : 'Sua conta agora é Pública.',
      );
      void refreshUser?.().catch(() => undefined);
    } catch (err) {
      const extracted = extractApiError(
        err,
        'Erro ao atualizar privacidade da conta.',
      );
      if (extracted.status === 429) {
        setPrivacyError(
          'Limite atingido: a privacidade só pode ser alterada 1 vez a cada 10 minutos.',
        );
      } else {
        setPrivacyError(extracted.message);
      }
    } finally {
      setPrivacyLoading(false);
    }
  };

  const handleTogglePref = (key: BooleanPrefKey, value: boolean) => {
    setPrefs((prev) => ({ ...prev, [key]: value }));
    setPrefsSuccess(null);
    setPrefsError(null);
  };

  const handleSavePreferences = async () => {
    if (prefsSaving) {
      return;
    }
    setPrefsSaving(true);
    setPrefsError(null);
    setPrefsSuccess(null);

    try {
      const saved = await updateNotificationPreferences(prefs);
      setPrefs({
        commentsEnabled: saved.commentsEnabled ?? prefs.commentsEnabled,
        likesEnabled: saved.likesEnabled ?? prefs.likesEnabled,
        followsEnabled: saved.followsEnabled ?? prefs.followsEnabled,
        rankingEnabled: saved.rankingEnabled ?? prefs.rankingEnabled,
        challengeEnabled: saved.challengeEnabled ?? prefs.challengeEnabled,
        invitationEnabled: saved.invitationEnabled ?? prefs.invitationEnabled,
        reminderEnabled: saved.reminderEnabled ?? prefs.reminderEnabled,
        streakEnabled: saved.streakEnabled ?? prefs.streakEnabled,
      });
      setPrefsSuccess('Preferências de notificação salvas com sucesso!');
    } catch (err) {
      const extracted = extractApiError(
        err,
        'Erro ao salvar preferências de notificação.',
      );
      setPrefsError(extracted.message);
    } finally {
      setPrefsSaving(false);
    }
  };

  const handleLogout = async () => {
    if (loggingOut) {
      return;
    }
    setLoggingOut(true);
    try {
      await logout();
    } finally {
      setLoggingOut(false);
    }
  };

  const twoFactorSubtitle = isTwoFactorRole(user?.globalRole)
    ? 'Configurar ou gerenciar 2FA'
    : 'Informações de segurança da conta';

  return (
    <ScreenContainer>
      <View style={{ gap: spacing.xs }}>
        <Badge
          label="Preferências"
          variant="primary"
          icon={<Settings size={12} color={colors.primary} />}
        />
        <Text variant="display" style={{ marginTop: spacing.xs }}>
          Ajustes
        </Text>
        <Text variant="bodyMuted">
          Personalize a aparência e gerencie a segurança da sua conta.
        </Text>
      </View>

      {/* Subscription Card */}
      <SubscriptionSettingsCard />

      {/* Appearance Card */}
      <Card variant="elevated">
        <View style={[styles.cardHeader, { marginBottom: spacing.md }]}>
          <Text variant="h3">Aparência</Text>
          <Badge
            testID="resolved-theme-badge"
            label={`Ativo: ${resolvedTheme === 'dark' ? 'Escuro' : 'Claro'}`}
            variant={resolvedTheme === 'dark' ? 'primary' : 'neutral'}
          />
        </View>

        <View
          style={[
            styles.segmented,
            {
              backgroundColor: colors.bgSecondary,
              borderColor: colors.border,
              borderRadius: radii.md,
              padding: spacing.xs,
              gap: spacing.xs,
            },
          ]}
        >
          {THEME_OPTIONS.map((option) => {
            const active = theme === option.mode;
            const iconColor = active ? colors.primary : colors.textMuted;
            return (
              <Pressable
                key={option.mode}
                testID={`theme-option-${option.mode}`}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                onPress={() => setTheme(option.mode)}
                style={[
                  styles.segmentItem,
                  {
                    backgroundColor: active ? colors.bgCard : 'transparent',
                    borderColor: active ? colors.border : 'transparent',
                    borderRadius: radii.sm,
                    paddingVertical: spacing.sm,
                  },
                ]}
              >
                {renderThemeIcon(option.mode, iconColor)}
                <Text
                  variant="label"
                  color={active ? colors.textMain : colors.textMuted}
                  style={{ fontSize: 13 }}
                >
                  {option.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </Card>

      {/* Security & Biometric Card */}
      <Card variant="elevated">
        <Text variant="h3" style={{ marginBottom: spacing.md }}>
          Segurança & Biometria
        </Text>

        <View style={{ gap: spacing.md }}>
          <View style={styles.settingRow}>
            <View
              style={[
                styles.rowIcon,
                {
                  backgroundColor: colors.primaryLight,
                  borderRadius: radii.sm,
                },
              ]}
            >
              <BiometricIcon size={18} color={colors.primary} />
            </View>
            <View style={styles.rowText}>
              <Text variant="label">{`Bloqueio por ${capability.label}`}</Text>
              <Text variant="caption">{biometricSubtitle}</Text>
            </View>
            <Switch
              testID="biometric-toggle"
              accessibilityLabel={`Bloqueio por ${capability.label}`}
              value={isEnabled}
              disabled={isAuthenticating || (!capability.isAvailable && !isEnabled)}
              onValueChange={(nextValue) => {
                void handleToggleBiometric(nextValue);
              }}
              trackColor={{
                false: colors.borderStrong,
                true: colors.primary,
              }}
              thumbColor={colors.textInverse}
            />
          </View>

          {biometricError ? (
            <View
              testID="settings-biometric-error"
              accessibilityRole="alert"
              style={[
                styles.feedbackBox,
                {
                  backgroundColor: colors.dangerLight,
                  borderColor: colors.dangerBorder,
                  borderRadius: radii.md,
                  padding: spacing.md,
                },
              ]}
            >
              <Text variant="caption" color={colors.dangerText}>
                {biometricError}
              </Text>
            </View>
          ) : null}

          {biometricStatus && !biometricError ? (
            <View
              testID="settings-biometric-status"
              style={[
                styles.feedbackBox,
                {
                  backgroundColor: colors.successLight,
                  borderColor: colors.success,
                  borderRadius: radii.md,
                  padding: spacing.md,
                },
              ]}
            >
              <Text variant="caption" color={colors.success}>
                {biometricStatus}
              </Text>
            </View>
          ) : null}

          <View style={[styles.divider, { backgroundColor: colors.border }]} />

          <Pressable
            testID="settings-two-factor-button"
            accessibilityRole="button"
            onPress={() => router.push('/security/two-factor' as Href)}
            style={({ pressed }) => [
              styles.navRow,
              {
                backgroundColor: pressed ? colors.bgSecondaryHover : colors.bgSecondary,
                borderColor: colors.border,
                borderRadius: radii.md,
                paddingHorizontal: spacing.md,
                paddingVertical: spacing.md,
              },
            ]}
          >
            <View
              style={[
                styles.rowIcon,
                {
                  backgroundColor: colors.primaryLight,
                  borderRadius: radii.sm,
                },
              ]}
            >
              <ShieldCheck size={18} color={colors.primary} />
            </View>
            <View style={styles.rowText}>
              <Text variant="label">Autenticação em 2 fatores (TOTP)</Text>
              <Text variant="caption">{twoFactorSubtitle}</Text>
            </View>
            <ChevronRight size={18} color={colors.textMuted} />
          </Pressable>
        </View>
      </Card>

      {/* Change Password Card */}
      <Card variant="elevated" style={{ gap: spacing.md }}>
        <View style={styles.sectionTitleRow}>
          <KeyRound size={18} color={colors.primary} />
          <Text variant="h3">Alterar Senha</Text>
        </View>

        <Input
          testID="current-password-input"
          label="Senha atual"
          value={currentPassword}
          onChangeText={(text) => {
            setCurrentPassword(text);
            setPasswordError(null);
            setPasswordSuccess(null);
          }}
          placeholder="Digite sua senha atual"
          secureTextEntry
          autoCapitalize="none"
          editable={!passwordLoading}
        />

        <Input
          testID="new-password-input"
          label="Nova senha"
          value={newPassword}
          onChangeText={(text) => {
            setNewPassword(text);
            setPasswordError(null);
            setPasswordSuccess(null);
          }}
          placeholder="Mínimo de 8 caracteres"
          secureTextEntry
          autoCapitalize="none"
          editable={!passwordLoading}
        />

        <Input
          testID="confirm-password-input"
          label="Confirmar nova senha"
          value={confirmPassword}
          onChangeText={(text) => {
            setConfirmPassword(text);
            setPasswordError(null);
            setPasswordSuccess(null);
          }}
          placeholder="Repita a nova senha"
          secureTextEntry
          autoCapitalize="none"
          editable={!passwordLoading}
        />

        {passwordError ? (
          <View
            testID="password-error"
            accessibilityRole="alert"
            style={[
              styles.feedbackBox,
              {
                backgroundColor: colors.dangerLight,
                borderColor: colors.dangerBorder,
                borderRadius: radii.md,
                padding: spacing.md,
              },
            ]}
          >
            <Text variant="caption" color={colors.dangerText}>
              {passwordError}
            </Text>
          </View>
        ) : null}

        {passwordSuccess ? (
          <View
            testID="password-success"
            style={[
              styles.feedbackBox,
              {
                backgroundColor: colors.successLight,
                borderColor: colors.success,
                borderRadius: radii.md,
                padding: spacing.md,
              },
            ]}
          >
            <Text variant="caption" color={colors.success}>
              {passwordSuccess}
            </Text>
          </View>
        ) : null}

        <Button
          testID="change-password-button"
          title="Salvar nova senha"
          variant="primary"
          fullWidth
          loading={passwordLoading}
          onPress={() => {
            void handleChangePassword();
          }}
        />
      </Card>

      {/* Account Privacy Card */}
      <Card variant="elevated" style={{ gap: spacing.md }}>
        <View style={styles.sectionTitleRow}>
          <Lock size={18} color={colors.primary} />
          <Text variant="h3">Privacidade da Conta</Text>
        </View>
        <Text variant="caption">
          Em uma conta privada, apenas seguidores aprovados podem ver seus
          emblemas e check-ins.
        </Text>

        <View
          style={[
            styles.segmented,
            {
              backgroundColor: colors.bgSecondary,
              borderColor: colors.border,
              borderRadius: radii.md,
              padding: spacing.xs,
              gap: spacing.xs,
            },
          ]}
        >
          <Pressable
            testID="privacy-public-button"
            accessibilityRole="button"
            accessibilityState={{ selected: !isPrivateState }}
            disabled={privacyLoading}
            onPress={() => {
              void handleChangePrivacy(false);
            }}
            style={[
              styles.segmentItem,
              {
                backgroundColor: !isPrivateState ? colors.bgCard : 'transparent',
                borderColor: !isPrivateState ? colors.border : 'transparent',
                borderRadius: radii.sm,
                paddingVertical: spacing.sm,
              },
            ]}
          >
            <Eye size={15} color={!isPrivateState ? colors.primary : colors.textMuted} />
            <Text
              variant="label"
              color={!isPrivateState ? colors.textMain : colors.textMuted}
              style={{ fontSize: 13 }}
            >
              Pública
            </Text>
          </Pressable>

          <Pressable
            testID="privacy-private-button"
            accessibilityRole="button"
            accessibilityState={{ selected: isPrivateState }}
            disabled={privacyLoading}
            onPress={() => {
              void handleChangePrivacy(true);
            }}
            style={[
              styles.segmentItem,
              {
                backgroundColor: isPrivateState ? colors.bgCard : 'transparent',
                borderColor: isPrivateState ? colors.border : 'transparent',
                borderRadius: radii.sm,
                paddingVertical: spacing.sm,
              },
            ]}
          >
            <Lock size={15} color={isPrivateState ? colors.primary : colors.textMuted} />
            <Text
              variant="label"
              color={isPrivateState ? colors.textMain : colors.textMuted}
              style={{ fontSize: 13 }}
            >
              Privada
            </Text>
          </Pressable>
        </View>

        {privacyError ? (
          <View
            testID="privacy-error"
            accessibilityRole="alert"
            style={[
              styles.feedbackBox,
              {
                backgroundColor: colors.dangerLight,
                borderColor: colors.dangerBorder,
                borderRadius: radii.md,
                padding: spacing.md,
              },
            ]}
          >
            <Text variant="caption" color={colors.dangerText}>
              {privacyError}
            </Text>
          </View>
        ) : null}

        {privacySuccess && !privacyError ? (
          <View
            testID="privacy-success"
            style={[
              styles.feedbackBox,
              {
                backgroundColor: colors.successLight,
                borderColor: colors.success,
                borderRadius: radii.md,
                padding: spacing.md,
              },
            ]}
          >
            <Text variant="caption" color={colors.success}>
              {privacySuccess}
            </Text>
          </View>
        ) : null}
      </Card>

      {/* Notification Preferences Card (8 toggles) */}
      <Card variant="elevated" style={{ gap: spacing.md }}>
        <View style={styles.sectionTitleRow}>
          <Bell size={18} color={colors.primary} />
          <Text variant="h3">Preferências de Notificações</Text>
        </View>

        <View style={{ gap: spacing.md }}>
          {NOTIFICATION_PREF_ITEMS.map((item) => (
            <View key={item.key} style={styles.settingRow}>
              <View style={styles.rowText}>
                <Text variant="label">{item.label}</Text>
                <Text variant="caption">{item.description}</Text>
              </View>
              <Switch
                testID={`notif-pref-${item.key}`}
                accessibilityLabel={item.label}
                value={prefs[item.key]}
                onValueChange={(value) => handleTogglePref(item.key, value)}
                trackColor={{
                  false: colors.borderStrong,
                  true: colors.primary,
                }}
                thumbColor={colors.textInverse}
              />
            </View>
          ))}
        </View>

        {prefsError ? (
          <View
            testID="notif-prefs-error"
            accessibilityRole="alert"
            style={[
              styles.feedbackBox,
              {
                backgroundColor: colors.dangerLight,
                borderColor: colors.dangerBorder,
                borderRadius: radii.md,
                padding: spacing.md,
              },
            ]}
          >
            <Text variant="caption" color={colors.dangerText}>
              {prefsError}
            </Text>
          </View>
        ) : null}

        {prefsSuccess && !prefsError ? (
          <View
            testID="notif-prefs-success"
            style={[
              styles.feedbackBox,
              {
                backgroundColor: colors.successLight,
                borderColor: colors.success,
                borderRadius: radii.md,
                padding: spacing.md,
              },
            ]}
          >
            <Text variant="caption" color={colors.success}>
              {prefsSuccess}
            </Text>
          </View>
        ) : null}

        <Button
          testID="save-notification-prefs-button"
          title="Salvar preferências"
          variant="primary"
          fullWidth
          loading={prefsSaving}
          onPress={() => {
            void handleSavePreferences();
          }}
        />
      </Card>

      {/* Local Reminders Card */}
      <LocalRemindersCard currentStreak={user?.currentStreak ?? 0} />

      {/* Widgets Preview Card */}
      <WidgetsPreviewCard user={user} />

      {/* Legal Policies Card */}
      <Card>
        <Pressable
          testID="open-legal-policies-button"
          accessibilityRole="button"
          onPress={() => setLegalModalVisible(true)}
          style={({ pressed }) => [
            styles.navRow,
            {
              backgroundColor: pressed ? colors.bgSecondaryHover : colors.bgSecondary,
              borderColor: colors.border,
              borderRadius: radii.md,
              paddingHorizontal: spacing.md,
              paddingVertical: spacing.md,
            },
          ]}
        >
          <View
            style={[
              styles.rowIcon,
              {
                backgroundColor: colors.primaryLight,
                borderRadius: radii.sm,
              },
            ]}
          >
            <FileText size={18} color={colors.primary} />
          </View>
          <View style={styles.rowText}>
            <Text variant="label">Políticas e Termos Legais</Text>
            <Text variant="caption">
              Termos de Uso, Privacidade, Cookies e LGPD
            </Text>
          </View>
          <ChevronRight size={18} color={colors.textMuted} />
        </Pressable>
      </Card>

      {/* Session Card */}
      <Card>
        <Text variant="h3" style={{ marginBottom: spacing.xs }}>
          Sessão
        </Text>
        <Text variant="bodyMuted" style={{ marginBottom: spacing.md }}>
          {user?.email ? `Conectado como ${user.email}` : 'Sessão ativa neste dispositivo'}
        </Text>
        <Button
          testID="logout-button"
          title="Sair da conta"
          variant="danger"
          fullWidth
          loading={loggingOut}
          leftIcon={<LogOut size={16} color={colors.textInverse} />}
          onPress={() => {
            void handleLogout();
          }}
        />
      </Card>

      {/* Account Lifecycle (Deactivate + Delete Permanently) */}
      <AccountLifecycleCard
        onAccountEnded={logout}
        isPremium={isPremium}
        onManageSubscription={() => {
          void openManageSubscription();
        }}
        onClearLocalData={async () => {
          await cancelAllStudyReminders().catch(() => undefined);
          appStorage.clearAll();
        }}
      />

      <LegalPoliciesModal
        visible={legalModalVisible}
        onClose={() => setLegalModalVisible(false)}
      />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sectionTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  segmented: {
    flexDirection: 'row',
    borderWidth: 1,
  },
  segmentItem: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    gap: 6,
  },
  settingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  navRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    gap: 12,
  },
  rowIcon: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowText: {
    flex: 1,
    gap: 2,
  },
  feedbackBox: {
    borderWidth: 1,
  },
  divider: {
    height: 1,
    width: '100%',
  },
});

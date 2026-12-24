import React, { useState } from 'react';
import { Pressable, StyleSheet, Switch, View } from 'react-native';
import { type Href, useRouter } from 'expo-router';
import {
  ChevronRight,
  Fingerprint,
  LogOut,
  Monitor,
  Moon,
  ScanFace,
  Settings,
  ShieldCheck,
  Sun,
} from 'lucide-react-native';

import { Badge, Button, Card, ScreenContainer, Text } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { useBiometric } from '@/context/BiometricContext';
import { isTwoFactorRole } from '@/services/authService';
import { useTheme, type ThemeMode } from '@/theme';

const THEME_OPTIONS: { mode: ThemeMode; label: string }[] = [
  { mode: 'light', label: 'Claro' },
  { mode: 'dark', label: 'Escuro' },
  { mode: 'system', label: 'Sistema' },
];

export default function SettingsScreen() {
  const router = useRouter();
  const { user, logout } = useAuth();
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
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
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

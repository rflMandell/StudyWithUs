import React from 'react';
import { StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Fingerprint, ScanFace } from 'lucide-react-native';

import { Badge, Button, Card, Text } from '@/components/ui';
import { useBiometric } from '@/context/BiometricContext';
import { useTheme } from '@/theme';

export interface BiometricLockScreenProps {
  userName?: string | null;
  onLogout: () => void | Promise<void>;
}

export function BiometricLockScreen({ userName, onLogout }: BiometricLockScreenProps) {
  const { colors, spacing } = useTheme();
  const { capability, isAuthenticating, error, unlock } = useBiometric();

  const trimmedName = userName?.trim();
  const subtitle = trimmedName
    ? `Olá, ${trimmedName}. Confirme sua identidade para continuar.`
    : 'Confirme sua identidade para continuar.';

  const IconComponent = capability.biometryType === 'face' ? ScanFace : Fingerprint;

  return (
    <View
      style={[
        StyleSheet.absoluteFillObject,
        styles.overlay,
        { backgroundColor: colors.bgMain },
      ]}
    >
      <SafeAreaView
        edges={['top', 'bottom', 'left', 'right']}
        style={[styles.safeArea, { paddingHorizontal: spacing['2xl'], paddingVertical: spacing.xl }]}
      >
        <View style={styles.header}>
          <Badge label="StudyWithUs" variant="primary" />
        </View>

        <View style={styles.centerContent}>
          <View
            style={[
              styles.iconCircle,
              {
                backgroundColor: colors.primaryLight,
                borderColor: colors.borderStrong,
                marginBottom: spacing['2xl'],
              },
            ]}
          >
            <IconComponent size={40} color={colors.primary} strokeWidth={1.75} />
          </View>

          <Text variant="h1" style={[styles.centeredText, { marginBottom: spacing.sm }]}>
            Aplicativo bloqueado
          </Text>

          <Text variant="bodyMuted" style={[styles.centeredText, { marginBottom: spacing['2xl'] }]}>
            {subtitle}
          </Text>

          {error ? (
            <Card
              accessibilityRole="alert"
              style={[
                styles.errorCard,
                {
                  backgroundColor: colors.dangerLight,
                  borderColor: colors.dangerBorder,
                  marginBottom: spacing.xl,
                },
              ]}
            >
              <Text variant="bodyMuted" color={colors.dangerText} style={styles.centeredText}>
                {error}
              </Text>
            </Card>
          ) : null}
        </View>

        <View style={[styles.actions, { gap: spacing.md }]}>
          <Button
            title={`Desbloquear com ${capability.label}`}
            variant="primary"
            size="lg"
            fullWidth
            loading={isAuthenticating}
            onPress={() => {
              void unlock();
            }}
            testID="biometric-unlock-button"
          />
          <Button
            title="Sair e entrar com senha"
            variant="ghost"
            size="md"
            fullWidth
            onPress={() => {
              void onLogout();
            }}
            testID="biometric-logout-button"
          />
        </View>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    zIndex: 999,
  },
  safeArea: {
    flex: 1,
    justifyContent: 'space-between',
  },
  header: {
    alignItems: 'center',
  },
  centerContent: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconCircle: {
    width: 88,
    height: 88,
    borderRadius: 44,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  centeredText: {
    textAlign: 'center',
  },
  errorCard: {
    width: '100%',
  },
  actions: {
    width: '100%',
  },
});

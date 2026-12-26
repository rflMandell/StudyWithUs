import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { type Href, useRouter } from 'expo-router';
import {
  AlertTriangle,
  Crown,
  ExternalLink,
  RotateCcw,
} from 'lucide-react-native';
import {
  formatBillingPeriodLabel,
  formatSubscriptionProviderLabel,
} from '@studywithus/shared/utils';

import { Badge, Button, Card, Text } from '@/components/ui';
import { useSubscription } from '@/context/SubscriptionContext';
import { useTheme } from '@/theme';

function formatPtBrDate(isoDate?: string | null): string | null {
  if (!isoDate) {
    return null;
  }
  const parsed = new Date(isoDate);
  if (Number.isNaN(parsed.getTime())) {
    return null;
  }
  const day = String(parsed.getDate()).padStart(2, '0');
  const month = String(parsed.getMonth() + 1).padStart(2, '0');
  const year = parsed.getFullYear();
  return `${day}/${month}/${year}`;
}

type FeedbackState = {
  kind: 'success' | 'info' | 'error';
  message: string;
} | null;

export function SubscriptionSettingsCard() {
  const router = useRouter();
  const { colors, radii, spacing } = useTheme();
  const {
    isPremium,
    provider,
    billingPeriod,
    willRenew,
    isInGracePeriod,
    expiresAt,
    gracePeriodExpiresAt,
    isRestoring,
    restorePurchases,
    openManageSubscription,
  } = useSubscription();

  const [restoreFeedback, setRestoreFeedback] = useState<FeedbackState>(null);

  const formattedExpiry = formatPtBrDate(expiresAt);
  const formattedGraceExpiry = formatPtBrDate(gracePeriodExpiresAt);
  const providerLabel = formatSubscriptionProviderLabel(provider);
  const periodLabel = formatBillingPeriodLabel(billingPeriod);

  const handleOpenPaywall = () => {
    router.push('/paywall?source=settings' as Href);
  };

  const handleRestore = async () => {
    if (isRestoring) {
      return;
    }
    setRestoreFeedback(null);
    const result = await restorePurchases();
    if (!result.success) {
      setRestoreFeedback({
        kind: 'error',
        message:
          result.error ?? 'Não foi possível restaurar suas compras agora.',
      });
      return;
    }
    if (result.restoredPremium) {
      setRestoreFeedback({
        kind: 'success',
        message: 'Assinatura StudyWithUs Pro restaurada com sucesso!',
      });
    } else {
      setRestoreFeedback({
        kind: 'info',
        message: 'Nenhuma assinatura ativa foi encontrada nesta conta da loja.',
      });
    }
  };

  const handleManage = () => {
    void openManageSubscription();
  };

  const feedbackStyle =
    restoreFeedback?.kind === 'success'
      ? {
          bg: colors.successLight,
          border: colors.success,
          text: colors.success,
        }
      : restoreFeedback?.kind === 'error'
        ? {
            bg: colors.dangerLight,
            border: colors.dangerBorder,
            text: colors.dangerText,
          }
        : {
            bg: colors.bgSecondary,
            border: colors.borderStrong,
            text: colors.textMuted,
          };

  return (
    <Card
      variant="elevated"
      testID="settings-subscription-card"
      style={{ gap: spacing.md }}
    >
      <View style={styles.headerRow}>
        <View style={styles.titleRow}>
          <Crown size={18} color={colors.primary} />
          <Text variant="h3">Assinatura</Text>
        </View>
        <Badge
          label={isPremium ? 'StudyWithUs Pro' : 'Gratuito'}
          variant={isPremium ? 'primary' : 'neutral'}
        />
      </View>

      <View style={{ gap: spacing.xs }}>
        {isPremium ? (
          <>
            <Text variant="label">{`Plano atual: StudyWithUs Pro (${periodLabel})`}</Text>
            <Text variant="caption">{`Origem: ${providerLabel}`}</Text>
            {formattedExpiry ? (
              <Text variant="caption">
                {willRenew
                  ? `Renovação prevista em ${formattedExpiry}`
                  : `Acesso disponível até ${formattedExpiry}`}
              </Text>
            ) : null}
          </>
        ) : (
          <>
            <Text variant="label">Plano atual: Gratuito</Text>
            <Text variant="caption">
              Desbloqueie insights avançados, cosméticos exclusivos, comunidades
              ilimitadas e presets personalizados de Pomodoro.
            </Text>
          </>
        )}
      </View>

      {isInGracePeriod ? (
        <View
          accessibilityRole="alert"
          testID="settings-grace-period-banner"
          style={[
            styles.warningBox,
            {
              backgroundColor: colors.warningLight,
              borderColor: colors.warningBorder,
              borderRadius: radii.md,
              padding: spacing.md,
              gap: spacing.sm,
            },
          ]}
        >
          <AlertTriangle size={18} color={colors.warningText} />
          <Text variant="caption" color={colors.warningText} style={styles.flexOne}>
            {formattedGraceExpiry
              ? `Pagamento pendente. Atualize sua forma de pagamento até ${formattedGraceExpiry} para manter o acesso Pro.`
              : 'Pagamento pendente. Atualize sua forma de pagamento na loja para não perder seu acesso Pro.'}
          </Text>
        </View>
      ) : null}

      <View style={{ gap: spacing.sm }}>
        <Button
          testID="settings-open-paywall-button"
          title={isPremium ? 'Ver planos' : 'Assinar StudyWithUs Pro'}
          variant={isPremium ? 'secondary' : 'primary'}
          fullWidth
          leftIcon={
            <Crown
              size={16}
              color={isPremium ? colors.textMain : colors.textInverse}
            />
          }
          onPress={handleOpenPaywall}
        />

        {isPremium ? (
          <Button
            testID="settings-manage-subscription-button"
            title="Gerenciar assinatura"
            variant="secondary"
            fullWidth
            leftIcon={<ExternalLink size={15} color={colors.textMain} />}
            onPress={handleManage}
          />
        ) : null}

        <Button
          testID="settings-restore-purchases-button"
          title="Restaurar compras"
          variant="ghost"
          fullWidth
          loading={isRestoring}
          leftIcon={<RotateCcw size={15} color={colors.primary} />}
          onPress={() => {
            void handleRestore();
          }}
        />
      </View>

      {restoreFeedback ? (
        <View
          testID="settings-restore-feedback"
          accessibilityRole="alert"
          style={[
            styles.feedbackBox,
            {
              backgroundColor: feedbackStyle.bg,
              borderColor: feedbackStyle.border,
              borderRadius: radii.md,
              padding: spacing.md,
            },
          ]}
        >
          <Text variant="caption" color={feedbackStyle.text}>
            {restoreFeedback.message}
          </Text>
        </View>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  warningBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    borderWidth: 1,
  },
  feedbackBox: {
    borderWidth: 1,
  },
  flexOne: {
    flex: 1,
  },
});

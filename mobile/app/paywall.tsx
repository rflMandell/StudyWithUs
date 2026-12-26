import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { type Href, useLocalSearchParams, useRouter } from 'expo-router';
import * as Haptics from 'expo-haptics';
import {
  AlertTriangle,
  CheckCircle2,
  Crown,
  ExternalLink,
  RotateCcw,
  Sparkles,
  X,
} from 'lucide-react-native';
import type { PaywallPackageOption } from '@studywithus/shared/types';
import {
  formatBillingPeriodLabel,
  formatSubscriptionProviderLabel,
} from '@studywithus/shared/utils';

import {
  LegalPoliciesModal,
  type LegalPolicyTab,
} from '@/components/settings/LegalPoliciesModal';
import {
  PaywallBenefitList,
  PlanSelectorCard,
} from '@/components/subscription';
import { Badge, Button, Card, ScreenContainer, Text } from '@/components/ui';
import {
  useSubscription,
  type PaywallSource,
} from '@/context/SubscriptionContext';
import { useTheme } from '@/theme';

const SOURCE_SUBTITLES: Record<PaywallSource, string> = {
  settings: 'Gerencie sua assinatura e desbloqueie todo o potencial do StudyWithUs.',
  analytics:
    'Desbloqueie índice de consistência, projeção semanal e insights de equilíbrio.',
  cosmetics:
    'Personalize seu perfil com títulos e bordas de avatar exclusivos Pro.',
  communities:
    'Crie comunidades ilimitadas e lidere quantos grupos de estudo quiser.',
  pomodoro:
    'Configure presets personalizados de foco e pausa para o seu ritmo.',
  profile: 'Destaque seu perfil com o selo Pro e libere todos os recursos.',
  deeplink: 'Conheça todos os benefícios exclusivos do StudyWithUs Pro.',
  general: 'Acelere sua rotina de estudos com recursos exclusivos.',
};

function normalizeSource(raw?: string): PaywallSource {
  switch (raw) {
    case 'settings':
    case 'analytics':
    case 'cosmetics':
    case 'communities':
    case 'pomodoro':
    case 'profile':
    case 'deeplink':
    case 'general':
      return raw;
    default:
      return 'general';
  }
}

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

type FeedbackBanner = {
  kind: 'success' | 'error' | 'info';
  message: string;
} | null;

export default function PaywallScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ source?: string }>();
  const source = normalizeSource(
    Array.isArray(params.source) ? params.source[0] : params.source,
  );
  const { colors, radii, spacing } = useTheme();

  const {
    isPremium,
    provider,
    billingPeriod,
    willRenew,
    isInGracePeriod,
    expiresAt,
    gracePeriodExpiresAt,
    packages,
    isPurchasing,
    isRestoring,
    error,
    clearError,
    purchasePackage,
    restorePurchases,
    openManageSubscription,
  } = useSubscription();

  const defaultSelectedId = useMemo(() => {
    const annual = packages.find((pkg) => pkg.billingPeriod === 'ANNUAL');
    return annual?.identifier ?? packages[0]?.identifier ?? null;
  }, [packages]);

  const [selectedIdentifier, setSelectedIdentifier] = useState<string | null>(
    defaultSelectedId,
  );
  const [feedback, setFeedback] = useState<FeedbackBanner>(null);
  const [legalModalVisible, setLegalModalVisible] = useState(false);
  const [legalTab, setLegalTab] = useState<LegalPolicyTab>('terms');

  useEffect(() => {
    if (
      !selectedIdentifier ||
      !packages.some((pkg) => pkg.identifier === selectedIdentifier)
    ) {
      setSelectedIdentifier(defaultSelectedId);
    }
  }, [defaultSelectedId, packages, selectedIdentifier]);

  const selectedPackage: PaywallPackageOption | null = useMemo(
    () =>
      packages.find((pkg) => pkg.identifier === selectedIdentifier) ??
      packages[0] ??
      null,
    [packages, selectedIdentifier],
  );

  const handleClose = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/(tabs)' as Href);
    }
  };

  const handleSelectPlan = (pkg: PaywallPackageOption) => {
    if (pkg.identifier !== selectedIdentifier) {
      Haptics.selectionAsync().catch(() => {});
    }
    setSelectedIdentifier(pkg.identifier);
    setFeedback(null);
    clearError();
  };

  const handleSubscribe = async () => {
    if (!selectedPackage || isPurchasing || isRestoring) {
      return;
    }
    setFeedback(null);
    clearError();

    const result = await purchasePackage(selectedPackage);
    if (result.success) {
      Haptics.notificationAsync(
        Haptics.NotificationFeedbackType.Success,
      ).catch(() => {});
      setFeedback({
        kind: 'success',
        message: 'Bem-vindo ao StudyWithUs Pro! Seus recursos já estão liberados.',
      });
      return;
    }

    if (result.cancelled) {
      setFeedback({
        kind: 'info',
        message: 'Compra cancelada. Nenhuma cobrança foi realizada.',
      });
      return;
    }

    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(
      () => {},
    );
    setFeedback({
      kind: 'error',
      message:
        result.error ?? 'Não foi possível concluir a assinatura. Tente novamente.',
    });
  };

  const handleRestore = async () => {
    if (isRestoring || isPurchasing) {
      return;
    }
    setFeedback(null);
    clearError();

    const result = await restorePurchases();
    if (!result.success) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(
        () => {},
      );
      setFeedback({
        kind: 'error',
        message:
          result.error ?? 'Não foi possível restaurar suas compras agora.',
      });
      return;
    }

    if (result.restoredPremium) {
      Haptics.notificationAsync(
        Haptics.NotificationFeedbackType.Success,
      ).catch(() => {});
      setFeedback({
        kind: 'success',
        message: 'Assinatura StudyWithUs Pro restaurada com sucesso!',
      });
    } else {
      setFeedback({
        kind: 'info',
        message: 'Nenhuma assinatura ativa foi encontrada nesta conta da loja.',
      });
    }
  };

  const handleOpenLegal = (tab: LegalPolicyTab) => {
    setLegalTab(tab);
    setLegalModalVisible(true);
  };

  const formattedExpiry = formatPtBrDate(expiresAt);
  const formattedGraceExpiry = formatPtBrDate(gracePeriodExpiresAt);
  const providerLabel = formatSubscriptionProviderLabel(provider);
  const periodLabel = formatBillingPeriodLabel(billingPeriod);

  const displayedFeedback: FeedbackBanner =
    feedback ?? (error ? { kind: 'error', message: error } : null);

  const feedbackColors =
    displayedFeedback?.kind === 'success'
      ? {
          bg: colors.successLight,
          border: colors.success,
          text: colors.success,
        }
      : displayedFeedback?.kind === 'error'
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

  const statusBadge = isInGracePeriod
    ? { label: 'Período de carência', variant: 'warning' as const }
    : willRenew
      ? { label: 'Ativo', variant: 'success' as const }
      : { label: 'Cancelamento agendado', variant: 'neutral' as const };

  return (
    <ScreenContainer>
      {/* Header */}
      <View style={styles.header}>
        <View style={styles.flexOne} />
        <Pressable
          testID="paywall-close-button"
          accessibilityRole="button"
          accessibilityLabel="Fechar paywall"
          hitSlop={8}
          onPress={handleClose}
          style={({ pressed }) => [
            styles.closeButton,
            {
              backgroundColor: colors.bgSecondary,
              borderColor: colors.border,
              borderRadius: radii.pill,
              opacity: pressed ? 0.8 : 1,
            },
          ]}
        >
          <X size={20} color={colors.textMain} />
        </Pressable>
      </View>

      {/* Hero Card */}
      <Card variant="premium" style={{ gap: spacing.sm }}>
        <View style={styles.heroBadgeRow}>
          <View style={styles.heroIconWrap}>
            <Crown size={26} color={colors.textInverse} />
          </View>
          <View style={styles.heroPill}>
            <Sparkles size={12} color={colors.textInverse} />
            <Text variant="caption" color={colors.textInverse}>
              Acesso completo
            </Text>
          </View>
        </View>
        <Text variant="display" color={colors.textInverse}>
          StudyWithUs Pro
        </Text>
        <Text variant="body" color={colors.textInverse} style={styles.heroSubtitle}>
          {SOURCE_SUBTITLES[source]}
        </Text>
      </Card>

      {/* Inline Feedback Banner */}
      {displayedFeedback ? (
        <View
          testID="paywall-feedback"
          accessibilityRole="alert"
          style={[
            styles.feedbackBox,
            {
              backgroundColor: feedbackColors.bg,
              borderColor: feedbackColors.border,
              borderRadius: radii.md,
              padding: spacing.md,
            },
          ]}
        >
          <Text variant="caption" color={feedbackColors.text}>
            {displayedFeedback.message}
          </Text>
        </View>
      ) : null}

      {isPremium ? (
        /* Already Premium View */
        <View testID="paywall-active-state" style={{ gap: spacing.lg }}>
          <Card variant="elevated" style={{ gap: spacing.md }}>
            <View style={styles.activeHeaderRow}>
              <View style={styles.activeTitleRow}>
                <CheckCircle2 size={20} color={colors.success} />
                <Text variant="h3">Você já é Pro</Text>
              </View>
              <Badge label={statusBadge.label} variant={statusBadge.variant} />
            </View>

            <View
              style={[
                styles.detailsList,
                {
                  backgroundColor: colors.bgSecondary,
                  borderColor: colors.border,
                  borderRadius: radii.md,
                  padding: spacing.md,
                  gap: spacing.sm,
                },
              ]}
            >
              <View style={styles.detailRow}>
                <Text variant="caption">Plano</Text>
                <Text variant="label">{`StudyWithUs Pro · ${periodLabel}`}</Text>
              </View>
              <View style={styles.detailRow}>
                <Text variant="caption">Provedor</Text>
                <Text variant="label">{providerLabel}</Text>
              </View>
              {formattedExpiry ? (
                <View style={styles.detailRow}>
                  <Text variant="caption">
                    {willRenew ? 'Próxima renovação' : 'Válido até'}
                  </Text>
                  <Text variant="label">{formattedExpiry}</Text>
                </View>
              ) : null}
            </View>

            {isInGracePeriod ? (
              <View
                accessibilityRole="alert"
                testID="paywall-grace-period-banner"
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
                <Text
                  variant="caption"
                  color={colors.warningText}
                  style={styles.flexOne}
                >
                  {formattedGraceExpiry
                    ? `Pagamento pendente. Regularize até ${formattedGraceExpiry} para manter seus benefícios Pro.`
                    : 'Pagamento pendente. Atualize sua forma de pagamento na loja para manter o acesso Pro.'}
                </Text>
              </View>
            ) : null}

            <View style={{ gap: spacing.sm }}>
              <Button
                testID="paywall-manage-button"
                title="Gerenciar assinatura"
                variant="primary"
                fullWidth
                leftIcon={<ExternalLink size={16} color={colors.textInverse} />}
                onPress={() => {
                  void openManageSubscription();
                }}
              />
              <Button
                testID="paywall-restore-button"
                title="Restaurar compras"
                variant="secondary"
                fullWidth
                loading={isRestoring}
                leftIcon={<RotateCcw size={15} color={colors.textMain} />}
                onPress={() => {
                  void handleRestore();
                }}
              />
            </View>
          </Card>

          <Card variant="default" style={{ gap: spacing.md }}>
            <Text variant="h3">Seus benefícios incluídos</Text>
            <PaywallBenefitList />
          </Card>
        </View>
      ) : (
        /* Free Upgrade View */
        <View style={{ gap: spacing.lg }}>
          <Card variant="elevated" style={{ gap: spacing.md }}>
            <Text variant="h3">Tudo o que você desbloqueia</Text>
            <PaywallBenefitList />
          </Card>

          <View style={{ gap: spacing.sm }}>
            <Text variant="h3">Escolha seu plano</Text>
            <PlanSelectorCard
              packages={packages}
              selectedIdentifier={selectedPackage?.identifier ?? null}
              onSelect={handleSelectPlan}
              disabled={isPurchasing || isRestoring}
            />
          </View>

          <View style={{ gap: spacing.sm }}>
            <Button
              testID="paywall-subscribe-button"
              title="Assinar StudyWithUs Pro"
              variant="primary"
              size="lg"
              fullWidth
              loading={isPurchasing}
              disabled={!selectedPackage || isRestoring}
              leftIcon={<Crown size={18} color={colors.textInverse} />}
              onPress={() => {
                void handleSubscribe();
              }}
            />
            <Button
              testID="paywall-restore-button"
              title="Restaurar compras"
              variant="ghost"
              fullWidth
              loading={isRestoring}
              disabled={isPurchasing}
              leftIcon={<RotateCcw size={15} color={colors.primary} />}
              onPress={() => {
                void handleRestore();
              }}
            />
          </View>

          {/* Auto-renewal Disclaimer & Legal Links */}
          <View style={{ gap: spacing.sm, paddingBottom: spacing.md }}>
            <Text variant="caption" style={styles.legalText}>
              O pagamento será cobrado na sua conta da App Store ou Google Play na
              confirmação da compra. A assinatura é renovada automaticamente, a
              menos que seja cancelada com pelo menos 24 horas de antecedência ao
              término do período atual. Você pode gerenciar ou cancelar a qualquer
              momento nas configurações da sua loja.
            </Text>
            <View style={[styles.legalLinksRow, { gap: spacing.md }]}>
              <Pressable
                testID="paywall-terms-button"
                accessibilityRole="button"
                onPress={() => handleOpenLegal('terms')}
              >
                <Text variant="caption" color={colors.primary}>
                  Termos de Uso
                </Text>
              </Pressable>
              <Text variant="caption">•</Text>
              <Pressable
                testID="paywall-privacy-button"
                accessibilityRole="button"
                onPress={() => handleOpenLegal('privacy')}
              >
                <Text variant="caption" color={colors.primary}>
                  Política de Privacidade
                </Text>
              </Pressable>
            </View>
          </View>
        </View>
      )}

      <LegalPoliciesModal
        key={legalTab}
        visible={legalModalVisible}
        initialTab={legalTab}
        onClose={() => setLegalModalVisible(false)}
      />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
  },
  flexOne: {
    flex: 1,
  },
  closeButton: {
    width: 38,
    height: 38,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
  },
  heroBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  heroIconWrap: {
    width: 48,
    height: 48,
    borderRadius: 14,
    backgroundColor: 'rgba(255, 255, 255, 0.18)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 9999,
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
  },
  heroSubtitle: {
    opacity: 0.92,
  },
  feedbackBox: {
    borderWidth: 1,
  },
  activeHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    flexWrap: 'wrap',
  },
  activeTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  detailsList: {
    borderWidth: 1,
  },
  detailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  warningBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    borderWidth: 1,
  },
  legalText: {
    textAlign: 'center',
    lineHeight: 17,
  },
  legalLinksRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
});

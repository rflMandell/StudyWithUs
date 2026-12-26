import React from 'react';
import { Text as RNText } from 'react-native';
import { fireEvent, render, waitFor } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import type {
  StudyHeatmapDay,
  StudySummary,
  SubjectDistribution,
  UserLevel,
} from '@studywithus/shared/types';

import { AdvancedAnalyticsCard } from '@/components/analytics/AdvancedAnalyticsCard';
import { CreateCommunityModal } from '@/components/communities/CreateCommunityModal';
import { LevelCosmeticsCard } from '@/components/gamification/LevelCosmeticsCard';
import { PremiumFeatureGate } from '@/components/subscription/PremiumFeatureGate';
import { SubscriptionSettingsCard } from '@/components/subscription/SubscriptionSettingsCard';
import {
  FALLBACK_SUBSCRIPTION_CONTEXT,
  SubscriptionContext,
  type SubscriptionContextValue,
} from '@/context/SubscriptionContext';
import * as communityService from '@/services/communityService';
import { ThemeProvider } from '@/theme';

jest.mock('@/services/communityService', () => ({
  createCommunity: jest.fn(),
}));

const mockedUseRouter = jest.mocked(useRouter);
const mockedCreateCommunity = jest.mocked(communityService.createCommunity);

function createSubscriptionValue(
  overrides: Partial<SubscriptionContextValue> = {},
): SubscriptionContextValue {
  const isPremium = overrides.isPremium ?? false;
  return {
    ...FALLBACK_SUBSCRIPTION_CONTEXT,
    isPremium,
    plan: isPremium ? 'PREMIUM' : 'FREE',
    clearError: jest.fn(),
    refreshSubscription: jest.fn(async () => undefined),
    purchasePackage: jest.fn(async () => ({ success: true })),
    restorePurchases: jest.fn(async () => ({
      success: true,
      restoredPremium: false,
    })),
    syncWithBackend: jest.fn(async () => null),
    openManageSubscription: jest.fn(async () => true),
    hasFeature: jest.fn(() => isPremium),
    ...overrides,
  };
}

function renderWithProviders(
  node: React.ReactElement,
  subscription?: Partial<SubscriptionContextValue>,
) {
  const subValue = createSubscriptionValue(subscription);
  const view = render(
    <SafeAreaProvider>
      <ThemeProvider initialMode="light">
        <SubscriptionContext.Provider value={subValue}>
          {node}
        </SubscriptionContext.Provider>
      </ThemeProvider>
    </SafeAreaProvider>,
  );
  return { ...view, subValue };
}

const SAMPLE_SUMMARY: StudySummary = {
  windowDays: 30,
  totalMinutes: 600,
  totalHours: 10,
  totalSessions: 12,
  activeDays: 18,
  dailyAverageMinutes: 30,
  dailyAverageHours: 0.5,
  consistencyPercent: 60,
  hoursToday: 0.5,
  hoursThisWeek: 3.5,
  hoursThisMonth: 10,
};

const SAMPLE_HEATMAP: StudyHeatmapDay[] = [
  { date: '2026-01-01', minutes: 45, sessionsCount: 1, intensityLevel: 2 },
  { date: '2026-01-02', minutes: 30, sessionsCount: 1, intensityLevel: 1 },
];

const SAMPLE_SUBJECTS: SubjectDistribution[] = [
  { subject: 'Cálculo I', totalMinutes: 420, totalHours: 7, sessionsCount: 7, percentage: 70 },
  { subject: 'Física', totalMinutes: 180, totalHours: 3, sessionsCount: 5, percentage: 30 },
];

const SAMPLE_LEVEL: UserLevel = {
  userId: 'user-1',
  level: 3,
  totalXp: 450,
  currentLevelXp: 150,
  nextLevelXp: 300,
  progressPercent: 50,
  activeTitle: 'TITLE_CALOURO',
  activeAvatarBorder: 'BORDER_NONE',
  unlockedCosmetics: [],
};

describe('Premium gating components', () => {
  const mockPush = jest.fn();

  beforeEach(() => {
    jest.clearAllMocks();
    mockedUseRouter.mockReturnValue({
      push: mockPush,
      replace: jest.fn(),
      back: jest.fn(),
      canGoBack: jest.fn(() => true),
      setParams: jest.fn(),
    } as unknown as ReturnType<typeof useRouter>);
  });

  describe('SubscriptionSettingsCard', () => {
    it('renders Free state, navigates to /paywall?source=settings, and triggers restore feedback', async () => {
      const restorePurchases = jest.fn(async () => ({
        success: true,
        restoredPremium: true,
      }));
      const { getByTestId, getByText } = renderWithProviders(
        <SubscriptionSettingsCard />,
        { isPremium: false, restorePurchases },
      );

      expect(getByText('Gratuito')).toBeTruthy();
      expect(getByText('Plano atual: Gratuito')).toBeTruthy();
      expect(getByText('Assinar StudyWithUs Pro')).toBeTruthy();

      fireEvent.press(getByTestId('settings-open-paywall-button'));
      expect(mockPush).toHaveBeenCalledWith('/paywall?source=settings');

      fireEvent.press(getByTestId('settings-restore-purchases-button'));
      await waitFor(() => {
        expect(restorePurchases).toHaveBeenCalledTimes(1);
        expect(getByTestId('settings-restore-feedback')).toBeTruthy();
        expect(
          getByText('Assinatura StudyWithUs Pro restaurada com sucesso!'),
        ).toBeTruthy();
      });
    });

    it('renders Premium state with Pro badge, provider, grace period banner, and manage button', () => {
      const openManageSubscription = jest.fn(async () => true);
      const { getByTestId, getByText } = renderWithProviders(
        <SubscriptionSettingsCard />,
        {
          isPremium: true,
          provider: 'GOOGLE_PLAY',
          billingPeriod: 'ANNUAL',
          willRenew: true,
          isInGracePeriod: true,
          expiresAt: '2026-12-31T12:00:00.000Z',
          gracePeriodExpiresAt: '2027-01-05T12:00:00.000Z',
          openManageSubscription,
        },
      );

      expect(getByText('StudyWithUs Pro')).toBeTruthy();
      expect(getByText('Origem: Google Play')).toBeTruthy();
      expect(getByText('Ver planos')).toBeTruthy();
      expect(getByTestId('settings-grace-period-banner')).toBeTruthy();
      expect(getByText(/05\/01\/2027/)).toBeTruthy();

      fireEvent.press(getByTestId('settings-manage-subscription-button'));
      expect(openManageSubscription).toHaveBeenCalledTimes(1);
    });
  });

  describe('PremiumFeatureGate', () => {
    it('shows lock CTA for Free users and navigates to paywall or calls onUnlockPress', () => {
      const first = renderWithProviders(
        <PremiumFeatureGate
          feature="custom_pomodoro_presets"
          title="Presets Pro"
          description="Desbloqueie presets."
          source="pomodoro"
          testID="pomodoro-gate"
        >
          <RNText>Conteúdo protegido</RNText>
        </PremiumFeatureGate>,
        { isPremium: false },
      );

      expect(first.queryByText('Conteúdo protegido')).toBeNull();
      fireEvent.press(first.getByTestId('pomodoro-gate-unlock-button'));
      expect(mockPush).toHaveBeenCalledWith('/paywall?source=pomodoro');
      first.unmount();

      const onUnlockPress = jest.fn();
      const second = renderWithProviders(
        <PremiumFeatureGate
          feature="custom_pomodoro_presets"
          title="Presets Pro"
          description="Desbloqueie presets."
          source="pomodoro"
          testID="pomodoro-gate"
          onUnlockPress={onUnlockPress}
        >
          <RNText>Conteúdo protegido</RNText>
        </PremiumFeatureGate>,
        { isPremium: false },
      );

      fireEvent.press(second.getByTestId('pomodoro-gate-unlock-button'));
      expect(onUnlockPress).toHaveBeenCalledTimes(1);
    });

    it('renders children directly for Premium users', () => {
      const { getByText, queryByTestId } = renderWithProviders(
        <PremiumFeatureGate
          feature="custom_pomodoro_presets"
          title="Presets Pro"
          description="Desbloqueie presets."
          source="pomodoro"
          testID="pomodoro-gate"
        >
          <RNText>Conteúdo protegido</RNText>
        </PremiumFeatureGate>,
        { isPremium: true },
      );

      expect(queryByTestId('pomodoro-gate')).toBeNull();
      expect(getByText('Conteúdo protegido')).toBeTruthy();
    });
  });

  describe('AdvancedAnalyticsCard', () => {
    it('shows gate for Free users and routes unlock CTA to /paywall?source=analytics', () => {
      const { getByTestId } = renderWithProviders(
        <AdvancedAnalyticsCard
          summary={SAMPLE_SUMMARY}
          heatmapDays={SAMPLE_HEATMAP}
          subjects={SAMPLE_SUBJECTS}
        />,
        { isPremium: false },
      );

      expect(getByTestId('advanced-analytics-gate')).toBeTruthy();
      fireEvent.press(getByTestId('advanced-analytics-gate-unlock-button'));
      expect(mockPush).toHaveBeenCalledWith('/paywall?source=analytics');
    });

    it('renders consistency index, weekly projection, and top subject for Premium users', () => {
      const { getByTestId, getByText } = renderWithProviders(
        <AdvancedAnalyticsCard
          summary={SAMPLE_SUMMARY}
          heatmapDays={SAMPLE_HEATMAP}
          subjects={SAMPLE_SUBJECTS}
        />,
        { isPremium: true },
      );

      expect(getByTestId('advanced-analytics-card')).toBeTruthy();
      expect(getByTestId('advanced-analytics-consistency').props.children).toBe('60%');
      // 30 min/day * 7 = 210 min = 3h 30m
      expect(getByTestId('advanced-analytics-projection').props.children).toBe('3h 30min');
      expect(getByText('Matéria em foco: Cálculo I')).toBeTruthy();
    });
  });

  describe('LevelCosmeticsCard', () => {
    it('locks Pro cosmetics for Free users and calls onOpenPaywall instead of onEquip', () => {
      const onEquip = jest.fn();
      const onOpenPaywall = jest.fn();
      const { getByTestId } = renderWithProviders(
        <LevelCosmeticsCard
          userLevel={SAMPLE_LEVEL}
          userName="Ana Silva"
          isPremium={false}
          onEquip={onEquip}
          onOpenPaywall={onOpenPaywall}
        />,
      );

      fireEvent.press(getByTestId('cosmetic-title-TITLE_PRO_SCHOLAR'));
      fireEvent.press(getByTestId('cosmetic-border-BORDER_PRO_ROYAL'));

      expect(onOpenPaywall).toHaveBeenCalledTimes(2);
      expect(onEquip).not.toHaveBeenCalled();
    });

    it('unlocks Pro cosmetics for Premium users and calls onEquip when tapped', () => {
      const onEquip = jest.fn();
      const onOpenPaywall = jest.fn();
      const { getByTestId } = renderWithProviders(
        <LevelCosmeticsCard
          userLevel={SAMPLE_LEVEL}
          userName="Ana Silva"
          isPremium={true}
          onEquip={onEquip}
          onOpenPaywall={onOpenPaywall}
        />,
      );

      fireEvent.press(getByTestId('cosmetic-title-TITLE_PRO_SCHOLAR'));
      fireEvent.press(getByTestId('cosmetic-border-BORDER_PRO_ROYAL'));

      expect(onOpenPaywall).not.toHaveBeenCalled();
      expect(onEquip).toHaveBeenCalledWith({ title: 'TITLE_PRO_SCHOLAR' });
      expect(onEquip).toHaveBeenCalledWith({ avatarBorder: 'BORDER_PRO_ROYAL' });
    });
  });

  describe('CreateCommunityModal', () => {
    it('shows upgrade button on 403 PAYWALL_LIMIT_EXCEEDED and navigates to /paywall?source=communities', async () => {
      const onClose = jest.fn();
      const onCreated = jest.fn();
      mockedCreateCommunity.mockRejectedValueOnce({
        response: {
          status: 403,
          data: {
            code: 'PAYWALL_LIMIT_EXCEEDED',
            message: 'Limite de comunidades do plano gratuito atingido.',
          },
        },
      });

      const { getByTestId, getByText } = renderWithProviders(
        <CreateCommunityModal
          visible={true}
          onClose={onClose}
          onCreated={onCreated}
        />,
      );

      fireEvent.changeText(
        getByTestId('create-community-name-input'),
        'Maratona Física',
      );
      fireEvent.press(getByTestId('create-community-submit'));

      await waitFor(() => {
        expect(getByTestId('create-community-upgrade-button')).toBeTruthy();
        expect(
          getByText('Limite de comunidades do plano gratuito atingido.'),
        ).toBeTruthy();
      });

      fireEvent.press(getByTestId('create-community-upgrade-button'));
      expect(onClose).toHaveBeenCalledTimes(1);
      expect(mockPush).toHaveBeenCalledWith('/paywall?source=communities');
      expect(onCreated).not.toHaveBeenCalled();
    });
  });
});

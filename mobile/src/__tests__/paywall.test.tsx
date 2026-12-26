import React from 'react';
import { fireEvent, render, waitFor } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';

import {
  FALLBACK_SUBSCRIPTION_CONTEXT,
  SubscriptionContext,
  type SubscriptionContextValue,
} from '@/context/SubscriptionContext';
import {
  resolveDeepLinkUrl,
  resolveNotificationDeepLink,
} from '@/services/deepLinking';
import { buildFallbackPaywallPackages } from '@/services/iapService';
import { ThemeProvider } from '@/theme';

import PaywallScreen from '../../app/paywall';

const mockedUseRouter = jest.mocked(useRouter);
const mockedUseLocalSearchParams = jest.mocked(useLocalSearchParams);

function createSubscriptionValue(
  overrides: Partial<SubscriptionContextValue> = {},
): SubscriptionContextValue {
  return {
    ...FALLBACK_SUBSCRIPTION_CONTEXT,
    packages: buildFallbackPaywallPackages(),
    clearError: jest.fn(),
    refreshSubscription: jest.fn(async () => undefined),
    purchasePackage: jest.fn(async () => ({ success: true })),
    restorePurchases: jest.fn(async () => ({
      success: true,
      restoredPremium: false,
    })),
    syncWithBackend: jest.fn(async () => null),
    openManageSubscription: jest.fn(async () => true),
    hasFeature: jest.fn(() => false),
    ...overrides,
  };
}

function renderPaywall(options?: {
  source?: string;
  subscription?: Partial<SubscriptionContextValue>;
}) {
  mockedUseLocalSearchParams.mockReturnValue(
    options?.source ? { source: options.source } : {},
  );
  const subValue = createSubscriptionValue(options?.subscription);

  const view = render(
    <SafeAreaProvider>
      <ThemeProvider initialMode="light">
        <SubscriptionContext.Provider value={subValue}>
          <PaywallScreen />
        </SubscriptionContext.Provider>
      </ThemeProvider>
    </SafeAreaProvider>,
  );

  return { ...view, subValue };
}

describe('PaywallScreen', () => {
  const mockBack = jest.fn();
  const mockReplace = jest.fn();
  const mockCanGoBack = jest.fn(() => true);

  beforeEach(() => {
    jest.clearAllMocks();
    mockCanGoBack.mockReturnValue(true);
    mockedUseRouter.mockReturnValue({
      push: jest.fn(),
      replace: mockReplace,
      back: mockBack,
      canGoBack: mockCanGoBack,
      setParams: jest.fn(),
    } as unknown as ReturnType<typeof useRouter>);
  });

  it('renders 5 Premium benefits, hero, and contextual subtitles for analytics, cosmetics, and communities', () => {
    const analytics = renderPaywall({ source: 'analytics' });
    expect(analytics.getByText('StudyWithUs Pro')).toBeTruthy();
    expect(analytics.getByTestId('paywall-benefit-analytics')).toBeTruthy();
    expect(analytics.getByTestId('paywall-benefit-cosmetics')).toBeTruthy();
    expect(analytics.getByTestId('paywall-benefit-communities')).toBeTruthy();
    expect(analytics.getByTestId('paywall-benefit-pomodoro')).toBeTruthy();
    expect(analytics.getByTestId('paywall-benefit-experience')).toBeTruthy();
    expect(
      analytics.getByText(
        'Desbloqueie índice de consistência, projeção semanal e insights de equilíbrio.',
      ),
    ).toBeTruthy();
    analytics.unmount();

    const cosmetics = renderPaywall({ source: 'cosmetics' });
    expect(
      cosmetics.getByText(
        'Personalize seu perfil com títulos e bordas de avatar exclusivos Pro.',
      ),
    ).toBeTruthy();
    cosmetics.unmount();

    const communities = renderPaywall({ source: 'communities' });
    expect(
      communities.getByText(
        'Crie comunidades ilimitadas e lidere quantos grupos de estudo quiser.',
      ),
    ).toBeTruthy();
  });

  it('pre-selects annual plan by default and switches selection between monthly and annual', () => {
    const { getByTestId } = renderPaywall();

    const annual = getByTestId('paywall-plan-annual');
    const monthly = getByTestId('paywall-plan-monthly');

    expect(annual.props.accessibilityState?.checked).toBe(true);
    expect(monthly.props.accessibilityState?.checked).toBe(false);

    fireEvent.press(monthly);
    expect(getByTestId('paywall-plan-monthly').props.accessibilityState?.checked).toBe(true);
    expect(getByTestId('paywall-plan-annual').props.accessibilityState?.checked).toBe(false);

    fireEvent.press(annual);
    expect(getByTestId('paywall-plan-annual').props.accessibilityState?.checked).toBe(true);
  });

  it('calls purchasePackage and shows success feedback on subscribe success', async () => {
    const purchasePackage = jest.fn(async () => ({ success: true }));
    const { getByTestId, getByText } = renderPaywall({
      subscription: { purchasePackage },
    });

    fireEvent.press(getByTestId('paywall-subscribe-button'));

    await waitFor(() => {
      expect(purchasePackage).toHaveBeenCalledTimes(1);
      expect(getByTestId('paywall-feedback')).toBeTruthy();
      expect(
        getByText('Bem-vindo ao StudyWithUs Pro! Seus recursos já estão liberados.'),
      ).toBeTruthy();
    });
  });

  it('shows calm informational message (no error) when user cancels purchase', async () => {
    const purchasePackage = jest.fn(async () => ({ success: false, cancelled: true }));
    const { getByTestId, getByText } = renderPaywall({
      subscription: { purchasePackage },
    });

    fireEvent.press(getByTestId('paywall-subscribe-button'));

    await waitFor(() => {
      expect(getByTestId('paywall-feedback')).toBeTruthy();
      expect(
        getByText('Compra cancelada. Nenhuma cobrança foi realizada.'),
      ).toBeTruthy();
    });
  });

  it('shows inline error feedback when purchase fails', async () => {
    const purchasePackage = jest.fn(async () => ({
      success: false,
      error: 'Sem conexão com a internet.',
    }));
    const { getByTestId, getByText } = renderPaywall({
      subscription: { purchasePackage },
    });

    fireEvent.press(getByTestId('paywall-subscribe-button'));

    await waitFor(() => {
      expect(getByTestId('paywall-feedback')).toBeTruthy();
      expect(getByText('Sem conexão com a internet.')).toBeTruthy();
    });
  });

  it('handles restore purchases: found, not found, and error states', async () => {
    // Active subscription restored
    const foundRestore = jest.fn(async () => ({
      success: true,
      restoredPremium: true,
    }));
    const first = renderPaywall({ subscription: { restorePurchases: foundRestore } });
    fireEvent.press(first.getByTestId('paywall-restore-button'));
    await waitFor(() => {
      expect(
        first.getByText('Assinatura StudyWithUs Pro restaurada com sucesso!'),
      ).toBeTruthy();
    });
    first.unmount();

    // No active subscription found
    const noneRestore = jest.fn(async () => ({
      success: true,
      restoredPremium: false,
    }));
    const second = renderPaywall({ subscription: { restorePurchases: noneRestore } });
    fireEvent.press(second.getByTestId('paywall-restore-button'));
    await waitFor(() => {
      expect(
        second.getByText(
          'Nenhuma assinatura ativa foi encontrada nesta conta da loja.',
        ),
      ).toBeTruthy();
    });
    second.unmount();

    // Restore error
    const errRestore = jest.fn(async () => ({
      success: false,
      restoredPremium: false,
      error: 'Falha ao consultar a loja.',
    }));
    const third = renderPaywall({ subscription: { restorePurchases: errRestore } });
    fireEvent.press(third.getByTestId('paywall-restore-button'));
    await waitFor(() => {
      expect(third.getByText('Falha ao consultar a loja.')).toBeTruthy();
    });
  });

  it('renders already-Premium view with plan period, provider, date, grace period warning, manage and restore buttons', () => {
    const openManageSubscription = jest.fn(async () => true);
    const { getByTestId, getByText } = renderPaywall({
      subscription: {
        isPremium: true,
        plan: 'PREMIUM',
        provider: 'APPLE_APP_STORE',
        billingPeriod: 'ANNUAL',
        willRenew: false,
        isInGracePeriod: true,
        expiresAt: '2026-12-31T12:00:00.000Z',
        gracePeriodExpiresAt: '2027-01-05T12:00:00.000Z',
        openManageSubscription,
      },
    });

    expect(getByTestId('paywall-active-state')).toBeTruthy();
    expect(getByText('StudyWithUs Pro · Anual')).toBeTruthy();
    expect(getByText('App Store')).toBeTruthy();
    expect(getByText('Válido até')).toBeTruthy();
    expect(getByText('31/12/2026')).toBeTruthy();
    expect(getByTestId('paywall-grace-period-banner')).toBeTruthy();
    expect(getByText(/Regularize até 05\/01\/2027/)).toBeTruthy();

    fireEvent.press(getByTestId('paywall-manage-button'));
    expect(openManageSubscription).toHaveBeenCalledTimes(1);
    expect(getByTestId('paywall-restore-button')).toBeTruthy();
  });

  it('opens LegalPoliciesModal when pressing Terms of Use or Privacy Policy links', async () => {
    const { getByTestId, getByText, getAllByText } = renderPaywall();

    fireEvent.press(getByTestId('paywall-terms-button'));
    await waitFor(() => {
      expect(getByText('Políticas e Termos')).toBeTruthy();
      expect(getAllByText('Termos de Uso').length).toBeGreaterThanOrEqual(2);
    });

    fireEvent.press(getByTestId('paywall-privacy-button'));
    await waitFor(() => {
      expect(getAllByText('Política de Privacidade').length).toBeGreaterThanOrEqual(2);
      expect(
        getByText(/Levamos a privacidade dos seus dados a sério\./),
      ).toBeTruthy();
    });
  });

  it('closes paywall safely using router.back() or fallback replace when cannot go back', () => {
    const first = renderPaywall();
    fireEvent.press(first.getByTestId('paywall-close-button'));
    expect(mockBack).toHaveBeenCalledTimes(1);
    first.unmount();

    mockCanGoBack.mockReturnValue(false);
    const second = renderPaywall();
    fireEvent.press(second.getByTestId('paywall-close-button'));
    expect(mockReplace).toHaveBeenCalledWith('/(tabs)');
  });
});

describe('Paywall deep links & notification routing', () => {
  it('resolves paywall and premium deep links with optional source query', () => {
    expect(resolveDeepLinkUrl('studywithus://paywall')).toBe('/paywall');
    expect(
      resolveDeepLinkUrl('https://studywithus.app/paywall?source=analytics'),
    ).toBe('/paywall?source=analytics');
    expect(resolveDeepLinkUrl('studywithus://premium')).toBe('/paywall');
  });

  it('resolves subscription notification types to /paywall?source=settings', () => {
    expect(
      resolveNotificationDeepLink({ type: 'SUBSCRIPTION_EXPIRING' }),
    ).toBe('/paywall?source=settings');
    expect(
      resolveNotificationDeepLink({ type: 'BILLING_ISSUE' }),
    ).toBe('/paywall?source=settings');
  });
});

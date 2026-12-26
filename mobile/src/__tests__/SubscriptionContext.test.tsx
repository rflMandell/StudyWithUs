import React from 'react';
import { Linking, Platform, Text as RNText } from 'react-native';
import { act, render, waitFor } from '@testing-library/react-native';
import type {
  PaywallPackageOption,
  SubscriptionInfo,
  User,
} from '@studywithus/shared/types';

import { AuthContext, type AuthContextValue } from '@/context/AuthContext';
import {
  SubscriptionProvider,
  type SubscriptionContextValue,
  useSubscription,
} from '@/context/SubscriptionContext';
import * as iapService from '@/services/iapService';
import * as subscriptionService from '@/services/subscriptionService';
import { appStorage } from '@/storage/localStorage';

jest.mock('@/services/iapService', () => {
  const actual = jest.requireActual('@/services/iapService');
  return {
    ...actual,
    configureRevenueCat: jest.fn(async () => true),
    identifyRevenueCatUser: jest.fn(async () => null),
    logOutRevenueCatUser: jest.fn(async () => undefined),
    getCurrentCustomerSnapshot: jest.fn(async () => null),
    fetchPaywallPackages: jest.fn(async () => ({
      packages: actual.buildFallbackPaywallPackages(),
      isFallback: true,
    })),
    purchasePaywallPackage: jest.fn(async () => ({
      success: false,
      error: 'Compra indisponível.',
    })),
    restoreIapPurchases: jest.fn(async () => ({
      success: true,
      restoredPremium: false,
    })),
    subscribeCustomerInfoUpdates: jest.fn(() => jest.fn()),
  };
});

jest.mock('@/services/subscriptionService', () => ({
  getMySubscription: jest.fn(),
  syncMySubscription: jest.fn(),
}));

const mockedIap = jest.mocked(iapService);
const mockedSubscriptionApi = jest.mocked(subscriptionService);

const SAMPLE_USER: User = {
  id: 'user-123',
  username: 'ana.silva',
  name: 'Ana Silva',
  email: 'ana@studywithus.app',
  globalRole: 'USER',
  status: 'ACTIVE',
  lifetimePoints: 1000,
  createdAt: '2026-01-01T00:00:00.000Z',
};

const FUTURE_EXPIRY = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();

function makeSubscription(overrides: Partial<SubscriptionInfo> = {}): SubscriptionInfo {
  return {
    id: 'sub-1',
    userId: SAMPLE_USER.id,
    plan: 'FREE',
    status: 'ACTIVE',
    provider: 'MOCK',
    productId: null,
    entitlementId: null,
    billingPeriod: null,
    willRenew: false,
    inGracePeriod: false,
    startedAt: '2026-01-01T00:00:00.000Z',
    expiresAt: null,
    gracePeriodExpiresAt: null,
    createdAt: '2026-01-01T00:00:00.000Z',
    environment: null,
    managementUrl: null,
    managedExternally: false,
    premium: false,
    active: true,
    ...overrides,
  };
}

function makeAuthValue(overrides: Partial<AuthContextValue> = {}): AuthContextValue {
  return {
    user: SAMPLE_USER,
    status: 'authenticated',
    isLoading: false,
    isAuthenticated: true,
    needsOnboarding: false,
    pendingDeepLink: null,
    login: jest.fn(),
    register: jest.fn(),
    loginWithOAuth: jest.fn(),
    logout: jest.fn(async () => undefined),
    refreshUser: jest.fn(),
    updateProfile: jest.fn(),
    completeOnboarding: jest.fn(),
    skipOnboarding: jest.fn(),
    setPendingDeepLink: jest.fn(),
    consumePendingDeepLink: jest.fn(() => null),
    ...overrides,
  };
}

function createConsumer() {
  let latest: SubscriptionContextValue | null = null;

  function Consumer() {
    const ctx = useSubscription();
    latest = ctx;
    return (
      <RNText testID="sub-state">
        {`${ctx.plan}|${String(ctx.isPremium)}|${ctx.provider}`}
      </RNText>
    );
  }

  return {
    Consumer,
    getLatest: () => {
      if (!latest) {
        throw new Error('SubscriptionContext not rendered yet');
      }
      return latest;
    },
  };
}

describe('SubscriptionContext', () => {
  const originalPlatformOS = Platform.OS;

  beforeEach(() => {
    jest.clearAllMocks();
    appStorage.clearAll();
    Object.defineProperty(Platform, 'OS', { value: 'ios', configurable: true });
    mockedIap.configureRevenueCat.mockResolvedValue(true);
    mockedIap.identifyRevenueCatUser.mockResolvedValue(null);
    mockedIap.subscribeCustomerInfoUpdates.mockReturnValue(jest.fn());
    mockedIap.fetchPaywallPackages.mockResolvedValue({
      packages: iapService.buildFallbackPaywallPackages(),
      isFallback: true,
    });
    mockedSubscriptionApi.getMySubscription.mockResolvedValue(makeSubscription());
    mockedSubscriptionApi.syncMySubscription.mockResolvedValue(
      makeSubscription({
        plan: 'PREMIUM',
        status: 'ACTIVE',
        provider: 'APPLE_APP_STORE',
        productId: 'studywithus_pro_annual',
        billingPeriod: 'ANNUAL',
        willRenew: true,
        expiresAt: FUTURE_EXPIRY,
        premium: true,
        active: true,
      }),
    );
  });

  afterEach(() => {
    Object.defineProperty(Platform, 'OS', {
      value: originalPlatformOS,
      configurable: true,
    });
    jest.restoreAllMocks();
  });

  it('returns safe fallback when useSubscription is called outside SubscriptionProvider', () => {
    const { Consumer, getLatest } = createConsumer();
    render(<Consumer />);

    const ctx = getLatest();
    expect(ctx.isPremium).toBe(false);
    expect(ctx.plan).toBe('FREE');
    expect(ctx.hasFeature('advanced_analytics')).toBe(false);
  });

  it('identifies user in RevenueCat on login and logs out + clears cache on logout', async () => {
    const cacheKey = `studywithus.subscription.cache.v1.${SAMPLE_USER.id}`;
    const { Consumer, getLatest } = createConsumer();

    const view = render(
      <AuthContext.Provider value={makeAuthValue()}>
        <SubscriptionProvider>
          <Consumer />
        </SubscriptionProvider>
      </AuthContext.Provider>,
    );

    await waitFor(() => {
      expect(mockedIap.identifyRevenueCatUser).toHaveBeenCalledWith(SAMPLE_USER.id);
      expect(mockedSubscriptionApi.getMySubscription).toHaveBeenCalledTimes(1);
    });

    await waitFor(() => {
      expect(appStorage.getString(cacheKey)).not.toBeNull();
    });

    view.rerender(
      <AuthContext.Provider
        value={makeAuthValue({ user: null, isAuthenticated: false, status: 'unauthenticated' })}
      >
        <SubscriptionProvider>
          <Consumer />
        </SubscriptionProvider>
      </AuthContext.Provider>,
    );

    await waitFor(() => {
      expect(mockedIap.logOutRevenueCatUser).toHaveBeenCalledTimes(1);
      expect(appStorage.getString(cacheKey)).toBeNull();
      expect(getLatest().isPremium).toBe(false);
      expect(getLatest().plan).toBe('FREE');
    });
  });

  it('unifies cross-platform Premium when backend returns active STRIPE while RevenueCat has no entitlement', async () => {
    mockedSubscriptionApi.getMySubscription.mockResolvedValueOnce(
      makeSubscription({
        plan: 'PREMIUM',
        status: 'ACTIVE',
        provider: 'STRIPE',
        billingPeriod: 'MONTHLY',
        willRenew: true,
        expiresAt: FUTURE_EXPIRY,
        premium: true,
        active: true,
        managementUrl: 'https://billing.stripe.com/session/abc',
        managedExternally: true,
      }),
    );
    mockedIap.identifyRevenueCatUser.mockResolvedValueOnce({
      isPremium: false,
      entitlementId: null,
      productId: null,
      billingPeriod: null,
      willRenew: false,
      isInGracePeriod: false,
      expiresAt: null,
      gracePeriodExpiresAt: null,
      managementUrl: null,
      provider: null,
    });

    const { Consumer, getLatest } = createConsumer();
    render(
      <AuthContext.Provider value={makeAuthValue()}>
        <SubscriptionProvider>
          <Consumer />
        </SubscriptionProvider>
      </AuthContext.Provider>,
    );

    await waitFor(() => {
      expect(getLatest().isPremium).toBe(true);
      expect(getLatest().provider).toBe('STRIPE');
      expect(getLatest().plan).toBe('PREMIUM');
    });
  });

  it('calls RevenueCat purchase, syncs backend, and updates state to Premium', async () => {
    const pkg: PaywallPackageOption = iapService.buildFallbackPaywallPackages()[1];
    mockedIap.purchasePaywallPackage.mockResolvedValueOnce({
      success: true,
      snapshot: {
        isPremium: true,
        entitlementId: 'premium',
        productId: 'studywithus_pro_annual',
        billingPeriod: 'ANNUAL',
        willRenew: true,
        isInGracePeriod: false,
        expiresAt: FUTURE_EXPIRY,
        gracePeriodExpiresAt: null,
        managementUrl: 'https://apps.apple.com/account/subscriptions',
        provider: 'APPLE_APP_STORE',
      },
    });

    const { Consumer, getLatest } = createConsumer();
    render(
      <AuthContext.Provider value={makeAuthValue()}>
        <SubscriptionProvider>
          <Consumer />
        </SubscriptionProvider>
      </AuthContext.Provider>,
    );

    await waitFor(() => {
      expect(getLatest().isLoading).toBe(false);
    });

    let result: { success: boolean; cancelled?: boolean; error?: string } | undefined;
    await act(async () => {
      result = await getLatest().purchasePackage(pkg);
    });

    expect(result).toEqual({ success: true });
    expect(mockedIap.purchasePaywallPackage).toHaveBeenCalledWith(pkg);
    expect(mockedSubscriptionApi.syncMySubscription).toHaveBeenCalledTimes(1);
    expect(getLatest().isPremium).toBe(true);
    expect(getLatest().provider).toBe('APPLE_APP_STORE');
  });

  it('restores purchases via RevenueCat and calls syncMySubscription when Premium is restored', async () => {
    mockedIap.restoreIapPurchases.mockResolvedValueOnce({
      success: true,
      restoredPremium: true,
      snapshot: {
        isPremium: true,
        entitlementId: 'premium',
        productId: 'studywithus_pro_annual',
        billingPeriod: 'ANNUAL',
        willRenew: true,
        isInGracePeriod: false,
        expiresAt: FUTURE_EXPIRY,
        gracePeriodExpiresAt: null,
        managementUrl: null,
        provider: 'APPLE_APP_STORE',
      },
    });

    const { Consumer, getLatest } = createConsumer();
    render(
      <AuthContext.Provider value={makeAuthValue()}>
        <SubscriptionProvider>
          <Consumer />
        </SubscriptionProvider>
      </AuthContext.Provider>,
    );

    await waitFor(() => {
      expect(getLatest().isLoading).toBe(false);
    });

    let restoreResult: { success: boolean; restoredPremium: boolean } | undefined;
    await act(async () => {
      restoreResult = await getLatest().restorePurchases();
    });

    expect(restoreResult).toEqual({ success: true, restoredPremium: true });
    expect(mockedSubscriptionApi.syncMySubscription).toHaveBeenCalledTimes(1);
    expect(getLatest().isPremium).toBe(true);
  });

  it('hydrates offline cache from appStorage when backend fetch fails', async () => {
    const cacheKey = `studywithus.subscription.cache.v1.${SAMPLE_USER.id}`;
    appStorage.set(
      cacheKey,
      JSON.stringify(
        makeSubscription({
          plan: 'PREMIUM',
          status: 'ACTIVE',
          provider: 'GOOGLE_PLAY',
          billingPeriod: 'ANNUAL',
          willRenew: true,
          expiresAt: FUTURE_EXPIRY,
          premium: true,
          active: true,
        }),
      ),
    );
    mockedSubscriptionApi.getMySubscription.mockRejectedValueOnce(new Error('offline'));

    const { Consumer, getLatest } = createConsumer();
    render(
      <AuthContext.Provider value={makeAuthValue()}>
        <SubscriptionProvider>
          <Consumer />
        </SubscriptionProvider>
      </AuthContext.Provider>,
    );

    await waitFor(() => {
      expect(getLatest().isLoading).toBe(false);
    });

    expect(getLatest().isPremium).toBe(true);
    expect(getLatest().provider).toBe('GOOGLE_PLAY');
    expect(getLatest().plan).toBe('PREMIUM');
  });

  it('openManageSubscription prefers managementUrl and falls back to platform store URL', async () => {
    const openUrlSpy = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);

    // Case 1: explicit managementUrl present
    mockedSubscriptionApi.getMySubscription.mockResolvedValueOnce(
      makeSubscription({
        plan: 'PREMIUM',
        status: 'ACTIVE',
        provider: 'STRIPE',
        expiresAt: FUTURE_EXPIRY,
        premium: true,
        managementUrl: 'https://billing.stripe.com/portal/123',
      }),
    );

    const first = createConsumer();
    const firstView = render(
      <AuthContext.Provider value={makeAuthValue()}>
        <SubscriptionProvider>
          <first.Consumer />
        </SubscriptionProvider>
      </AuthContext.Provider>,
    );

    await waitFor(() => {
      expect(first.getLatest().managementUrl).toBe('https://billing.stripe.com/portal/123');
    });

    await act(async () => {
      await first.getLatest().openManageSubscription();
    });
    expect(openUrlSpy).toHaveBeenCalledWith('https://billing.stripe.com/portal/123');
    firstView.unmount();

    // Case 2: fallback to Android Play Store URL when managementUrl is absent
    openUrlSpy.mockClear();
    Object.defineProperty(Platform, 'OS', { value: 'android', configurable: true });
    mockedSubscriptionApi.getMySubscription.mockResolvedValueOnce(
      makeSubscription({
        plan: 'PREMIUM',
        status: 'ACTIVE',
        provider: 'GOOGLE_PLAY',
        expiresAt: FUTURE_EXPIRY,
        premium: true,
        managementUrl: null,
      }),
    );

    const second = createConsumer();
    render(
      <AuthContext.Provider value={makeAuthValue()}>
        <SubscriptionProvider>
          <second.Consumer />
        </SubscriptionProvider>
      </AuthContext.Provider>,
    );

    await waitFor(() => {
      expect(second.getLatest().provider).toBe('GOOGLE_PLAY');
    });

    await act(async () => {
      await second.getLatest().openManageSubscription();
    });
    expect(openUrlSpy).toHaveBeenCalledWith(
      'https://play.google.com/store/account/subscriptions',
    );
  });

  it('hasFeature returns true for all 4 feature keys when Premium and false when Free', async () => {
    const features = [
      'advanced_analytics',
      'premium_cosmetics',
      'unlimited_communities',
      'custom_pomodoro_presets',
    ] as const;

    // Free
    const free = createConsumer();
    const freeView = render(
      <AuthContext.Provider value={makeAuthValue()}>
        <SubscriptionProvider>
          <free.Consumer />
        </SubscriptionProvider>
      </AuthContext.Provider>,
    );

    await waitFor(() => {
      expect(free.getLatest().isLoading).toBe(false);
    });
    for (const key of features) {
      expect(free.getLatest().hasFeature(key)).toBe(false);
    }
    freeView.unmount();

    // Premium
    mockedSubscriptionApi.getMySubscription.mockResolvedValueOnce(
      makeSubscription({
        plan: 'PREMIUM',
        status: 'ACTIVE',
        provider: 'APPLE_APP_STORE',
        expiresAt: FUTURE_EXPIRY,
        premium: true,
        active: true,
      }),
    );
    const pro = createConsumer();
    render(
      <AuthContext.Provider value={makeAuthValue()}>
        <SubscriptionProvider>
          <pro.Consumer />
        </SubscriptionProvider>
      </AuthContext.Provider>,
    );

    await waitFor(() => {
      expect(pro.getLatest().isPremium).toBe(true);
    });
    for (const key of features) {
      expect(pro.getLatest().hasFeature(key)).toBe(true);
    }
  });
});

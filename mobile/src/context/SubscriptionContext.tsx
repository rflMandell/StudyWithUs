import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Linking, Platform } from 'react-native';
import { QueryClientContext } from '@tanstack/react-query';
import type {
  PaywallPackageOption,
  PremiumFeatureKey,
  SubscriptionBillingPeriod,
  SubscriptionInfo,
  SubscriptionPlan,
  SubscriptionProvider,
  SubscriptionStatus,
} from '@studywithus/shared/types';
import {
  hasPremiumFeature,
  isSubscriptionInGracePeriod,
  isSubscriptionPremium,
} from '@studywithus/shared/utils';

import { useAuth } from '@/context/AuthContext';
import {
  buildFallbackPaywallPackages,
  configureRevenueCat,
  type EntitlementSnapshot,
  fetchPaywallPackages,
  getCurrentCustomerSnapshot,
  identifyRevenueCatUser,
  logOutRevenueCatUser,
  purchasePaywallPackage,
  restoreIapPurchases,
  subscribeCustomerInfoUpdates,
} from '@/services/iapService';
import {
  getMySubscription,
  syncMySubscription,
} from '@/services/subscriptionService';
import { appStorage } from '@/storage/localStorage';

export type PaywallSource =
  | 'settings'
  | 'analytics'
  | 'cosmetics'
  | 'communities'
  | 'pomodoro'
  | 'profile'
  | 'deeplink'
  | 'general';

export interface SubscriptionContextValue {
  subscription: SubscriptionInfo | null;
  isPremium: boolean;
  plan: SubscriptionPlan;
  status: SubscriptionStatus;
  provider: SubscriptionProvider;
  productId: string | null;
  billingPeriod: SubscriptionBillingPeriod | null;
  willRenew: boolean;
  isInGracePeriod: boolean;
  expiresAt: string | null;
  gracePeriodExpiresAt: string | null;
  managementUrl: string | null;
  managedExternally: boolean;
  packages: PaywallPackageOption[];
  isLoading: boolean;
  isPurchasing: boolean;
  isRestoring: boolean;
  isSyncing: boolean;
  isRevenueCatConfigured: boolean;
  error: string | null;
  clearError: () => void;
  refreshSubscription: () => Promise<void>;
  purchasePackage: (
    pkg: PaywallPackageOption,
  ) => Promise<{ success: boolean; cancelled?: boolean; error?: string }>;
  restorePurchases: () => Promise<{
    success: boolean;
    restoredPremium: boolean;
    error?: string;
  }>;
  syncWithBackend: () => Promise<SubscriptionInfo | null>;
  openManageSubscription: () => Promise<boolean>;
  hasFeature: (feature: PremiumFeatureKey) => boolean;
}

const SUBSCRIPTION_CACHE_PREFIX = 'studywithus.subscription.cache.v1.';
const APPLE_MANAGE_SUBSCRIPTIONS_URL =
  'https://apps.apple.com/account/subscriptions';
const GOOGLE_PLAY_MANAGE_SUBSCRIPTIONS_URL =
  'https://play.google.com/store/account/subscriptions';

export const FALLBACK_SUBSCRIPTION_CONTEXT: SubscriptionContextValue = {
  subscription: null,
  isPremium: false,
  plan: 'FREE',
  status: 'ACTIVE',
  provider: 'MOCK',
  productId: null,
  billingPeriod: null,
  willRenew: false,
  isInGracePeriod: false,
  expiresAt: null,
  gracePeriodExpiresAt: null,
  managementUrl: null,
  managedExternally: false,
  packages: buildFallbackPaywallPackages(),
  isLoading: false,
  isPurchasing: false,
  isRestoring: false,
  isSyncing: false,
  isRevenueCatConfigured: false,
  error: null,
  clearError: () => undefined,
  refreshSubscription: async () => undefined,
  purchasePackage: async () => ({
    success: false,
    error:
      'As compras in-app estão indisponíveis neste ambiente. Configure as chaves do RevenueCat em um build nativo.',
  }),
  restorePurchases: async () => ({
    success: false,
    restoredPremium: false,
    error:
      'Restauração disponível apenas no app iOS/Android configurado com a loja.',
  }),
  syncWithBackend: async () => null,
  openManageSubscription: async () => false,
  hasFeature: () => false,
};

export const SubscriptionContext =
  createContext<SubscriptionContextValue | null>(null);

function getSubscriptionCacheKey(userId: string): string {
  return `${SUBSCRIPTION_CACHE_PREFIX}${userId}`;
}

function readCachedSubscription(userId: string): SubscriptionInfo | null {
  try {
    const raw = appStorage.getString(getSubscriptionCacheKey(userId));
    if (!raw) {
      return null;
    }
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') {
      return null;
    }
    const candidate = parsed as Partial<SubscriptionInfo>;
    if (
      typeof candidate.userId !== 'string' ||
      (candidate.plan !== 'FREE' && candidate.plan !== 'PREMIUM')
    ) {
      return null;
    }
    return candidate as SubscriptionInfo;
  } catch {
    return null;
  }
}

function writeCachedSubscription(userId: string, sub: SubscriptionInfo): void {
  try {
    appStorage.set(getSubscriptionCacheKey(userId), JSON.stringify(sub));
  } catch {
    // Cache persistence is best-effort.
  }
}

function clearCachedSubscription(userId: string): void {
  try {
    appStorage.delete(getSubscriptionCacheKey(userId));
  } catch {
    // Cache cleanup is best-effort.
  }
}

function isSafeHttpUrl(url: string | null | undefined): url is string {
  if (!url) {
    return false;
  }
  const trimmed = url.trim();
  return /^https?:\/\//i.test(trimmed);
}

export interface SubscriptionProviderProps {
  children: React.ReactNode;
}

export function SubscriptionProvider({ children }: SubscriptionProviderProps) {
  const { user, isAuthenticated } = useAuth();
  const queryClient = useContext(QueryClientContext);

  const [subscription, setSubscription] = useState<SubscriptionInfo | null>(null);
  const [entitlementSnapshot, setEntitlementSnapshot] =
    useState<EntitlementSnapshot | null>(null);
  const [packages, setPackages] = useState<PaywallPackageOption[]>(() =>
    buildFallbackPaywallPackages(),
  );
  const [isLoading, setIsLoading] = useState(false);
  const [isPurchasing, setIsPurchasing] = useState(false);
  const [isRestoring, setIsRestoring] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [isRevenueCatConfigured, setIsRevenueCatConfigured] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const previousUserIdRef = useRef<string | null>(null);
  const userId = isAuthenticated ? (user?.id ?? null) : null;

  const clearError = useCallback(() => {
    setError(null);
  }, []);

  const invalidateSubscriptionQueries = useCallback(() => {
    if (!queryClient) {
      return;
    }
    void queryClient.invalidateQueries({ queryKey: ['subscription'] });
    void queryClient.invalidateQueries({ queryKey: ['user'] });
  }, [queryClient]);

  const syncWithBackend = useCallback(async (): Promise<SubscriptionInfo | null> => {
    if (!userId) {
      return null;
    }

    setIsSyncing(true);
    try {
      const synced = await syncMySubscription();
      setSubscription(synced);
      writeCachedSubscription(userId, synced);
      invalidateSubscriptionQueries();
      return synced;
    } catch {
      return null;
    } finally {
      setIsSyncing(false);
    }
  }, [invalidateSubscriptionQueries, userId]);

  const refreshSubscription = useCallback(async (): Promise<void> => {
    if (!userId) {
      return;
    }

    setIsLoading(true);
    try {
      const [backendResult, rcResult, packagesResult] = await Promise.allSettled([
        getMySubscription(),
        getCurrentCustomerSnapshot(),
        fetchPaywallPackages(),
      ]);

      if (backendResult.status === 'fulfilled') {
        setSubscription(backendResult.value);
        writeCachedSubscription(userId, backendResult.value);
        invalidateSubscriptionQueries();
      }

      if (rcResult.status === 'fulfilled' && rcResult.value !== null) {
        setEntitlementSnapshot(rcResult.value);
      }

      if (packagesResult.status === 'fulfilled') {
        setPackages(packagesResult.value.packages);
      }
    } finally {
      setIsLoading(false);
    }
  }, [invalidateSubscriptionQueries, userId]);

  useEffect(() => {
    let cancelled = false;
    let unsubscribeUpdates: (() => void) | null = null;
    const previousUserId = previousUserIdRef.current;

    if (!userId) {
      if (previousUserId) {
        clearCachedSubscription(previousUserId);
        void logOutRevenueCatUser();
      }
      previousUserIdRef.current = null;
      setSubscription(null);
      setEntitlementSnapshot(null);
      setError(null);
      setIsLoading(false);
      return () => {
        cancelled = true;
      };
    }

    if (previousUserId && previousUserId !== userId) {
      clearCachedSubscription(previousUserId);
    }
    previousUserIdRef.current = userId;

    const cached = readCachedSubscription(userId);
    setSubscription(cached);
    setEntitlementSnapshot(null);
    setError(null);
    setIsLoading(true);

    void (async () => {
      try {
        const configured = await configureRevenueCat(userId);
        if (cancelled) {
          return;
        }
        setIsRevenueCatConfigured(configured);

        if (configured) {
          unsubscribeUpdates = subscribeCustomerInfoUpdates((snapshot) => {
            if (!cancelled) {
              setEntitlementSnapshot(snapshot);
            }
          });
        }

        const [backendResult, rcResult, packagesResult] = await Promise.allSettled([
          getMySubscription(),
          configured ? identifyRevenueCatUser(userId) : Promise.resolve(null),
          fetchPaywallPackages(),
        ]);

        if (cancelled) {
          return;
        }

        if (backendResult.status === 'fulfilled') {
          setSubscription(backendResult.value);
          writeCachedSubscription(userId, backendResult.value);
        }

        if (rcResult.status === 'fulfilled' && rcResult.value !== null) {
          setEntitlementSnapshot(rcResult.value);
        }

        if (packagesResult.status === 'fulfilled') {
          setPackages(packagesResult.value.packages);
        }
      } finally {
        if (!cancelled) {
          setIsLoading(false);
        }
      }
    })();

    return () => {
      cancelled = true;
      if (unsubscribeUpdates) {
        unsubscribeUpdates();
      }
    };
  }, [userId]);

  const backendPremium = useMemo(
    () => isSubscriptionPremium(subscription),
    [subscription],
  );
  const backendInGrace = useMemo(
    () => isSubscriptionInGracePeriod(subscription),
    [subscription],
  );
  const rcPremium = Boolean(entitlementSnapshot?.isPremium);
  const rcInGrace = Boolean(entitlementSnapshot?.isInGracePeriod);

  const isPremium = backendPremium || rcPremium;
  const isInGracePeriod = backendInGrace || rcInGrace;

  const plan: SubscriptionPlan = isPremium
    ? 'PREMIUM'
    : (subscription?.plan ?? 'FREE');

  const status: SubscriptionStatus = isInGracePeriod
    ? 'PAST_DUE'
    : rcPremium && !backendPremium
      ? 'ACTIVE'
      : (subscription?.status ?? 'ACTIVE');

  const provider: SubscriptionProvider =
    rcPremium && !backendPremium && entitlementSnapshot?.provider
      ? entitlementSnapshot.provider
      : (subscription?.provider ?? entitlementSnapshot?.provider ?? 'MOCK');

  const productId = subscription?.productId ?? entitlementSnapshot?.productId ?? null;
  const billingPeriod =
    subscription?.billingPeriod ?? entitlementSnapshot?.billingPeriod ?? null;
  const willRenew =
    rcPremium && entitlementSnapshot
      ? entitlementSnapshot.willRenew
      : (subscription?.willRenew ?? false);
  const expiresAt = subscription?.expiresAt ?? entitlementSnapshot?.expiresAt ?? null;
  const gracePeriodExpiresAt =
    subscription?.gracePeriodExpiresAt ??
    entitlementSnapshot?.gracePeriodExpiresAt ??
    null;
  const managementUrl =
    subscription?.managementUrl ?? entitlementSnapshot?.managementUrl ?? null;
  const managedExternally =
    subscription?.managedExternally ??
    (provider === 'APPLE_APP_STORE' ||
      provider === 'GOOGLE_PLAY' ||
      provider === 'STRIPE');

  const purchasePackage = useCallback(
    async (
      pkg: PaywallPackageOption,
    ): Promise<{ success: boolean; cancelled?: boolean; error?: string }> => {
      setError(null);
      setIsPurchasing(true);
      try {
        const result = await purchasePaywallPackage(pkg);
        if (result.success) {
          if (result.snapshot) {
            setEntitlementSnapshot(result.snapshot);
          }
          await syncWithBackend();
          return { success: true };
        }

        if (result.cancelled) {
          return { success: false, cancelled: true };
        }

        const errorMessage =
          result.error ?? 'Não foi possível concluir a assinatura. Tente novamente.';
        setError(errorMessage);
        return { success: false, error: errorMessage };
      } finally {
        setIsPurchasing(false);
      }
    },
    [syncWithBackend],
  );

  const restorePurchases = useCallback(async (): Promise<{
    success: boolean;
    restoredPremium: boolean;
    error?: string;
  }> => {
    setError(null);
    setIsRestoring(true);
    try {
      const result = await restoreIapPurchases();
      if (result.success) {
        if (result.snapshot) {
          setEntitlementSnapshot(result.snapshot);
        }
        if (result.restoredPremium) {
          await syncWithBackend();
        }
        return {
          success: true,
          restoredPremium: result.restoredPremium,
        };
      }

      const errorMessage =
        result.error ?? 'Não foi possível restaurar as compras. Tente novamente.';
      setError(errorMessage);
      return {
        success: false,
        restoredPremium: false,
        error: errorMessage,
      };
    } finally {
      setIsRestoring(false);
    }
  }, [syncWithBackend]);

  const openManageSubscription = useCallback(async (): Promise<boolean> => {
    const fallbackUrl =
      provider === 'APPLE_APP_STORE' ||
      (provider !== 'GOOGLE_PLAY' && Platform.OS === 'ios')
        ? APPLE_MANAGE_SUBSCRIPTIONS_URL
        : GOOGLE_PLAY_MANAGE_SUBSCRIPTIONS_URL;
    const targetUrl = isSafeHttpUrl(managementUrl) ? managementUrl : fallbackUrl;

    try {
      await Linking.openURL(targetUrl);
      return true;
    } catch {
      return false;
    }
  }, [managementUrl, provider]);

  const hasFeature = useCallback(
    (feature: PremiumFeatureKey): boolean => {
      if (rcPremium) {
        return true;
      }
      return hasPremiumFeature(subscription, feature);
    },
    [rcPremium, subscription],
  );

  const value = useMemo<SubscriptionContextValue>(
    () => ({
      subscription,
      isPremium,
      plan,
      status,
      provider,
      productId,
      billingPeriod,
      willRenew,
      isInGracePeriod,
      expiresAt,
      gracePeriodExpiresAt,
      managementUrl,
      managedExternally,
      packages,
      isLoading,
      isPurchasing,
      isRestoring,
      isSyncing,
      isRevenueCatConfigured,
      error,
      clearError,
      refreshSubscription,
      purchasePackage,
      restorePurchases,
      syncWithBackend,
      openManageSubscription,
      hasFeature,
    }),
    [
      billingPeriod,
      clearError,
      error,
      expiresAt,
      gracePeriodExpiresAt,
      hasFeature,
      isInGracePeriod,
      isLoading,
      isPremium,
      isPurchasing,
      isRestoring,
      isRevenueCatConfigured,
      isSyncing,
      managedExternally,
      managementUrl,
      openManageSubscription,
      packages,
      plan,
      productId,
      provider,
      purchasePackage,
      refreshSubscription,
      restorePurchases,
      status,
      subscription,
      syncWithBackend,
      willRenew,
    ],
  );

  return (
    <SubscriptionContext.Provider value={value}>
      {children}
    </SubscriptionContext.Provider>
  );
}

export function useSubscription(): SubscriptionContextValue {
  return useContext(SubscriptionContext) ?? FALLBACK_SUBSCRIPTION_CONTEXT;
}

export type SubscriptionPlan = 'FREE' | 'PREMIUM';

export type SubscriptionProvider =
  | 'STRIPE'
  | 'MERCADOPAGO'
  | 'REVENUECAT'
  | 'APPLE_APP_STORE'
  | 'GOOGLE_PLAY'
  | 'MOCK';

export type SubscriptionStatus = 'PENDING' | 'ACTIVE' | 'CANCELED' | 'EXPIRED' | 'PAST_DUE';

export type SubscriptionBillingPeriod = 'MONTHLY' | 'ANNUAL' | 'LIFETIME' | 'UNKNOWN';

export type SubscriptionEnvironment = 'PRODUCTION' | 'SANDBOX';

export type PremiumFeatureKey =
  | 'advanced_analytics'
  | 'premium_cosmetics'
  | 'unlimited_communities'
  | 'custom_pomodoro_presets';

export type IapProductId = 'studywithus_pro_monthly' | 'studywithus_pro_annual';

export interface SubscriptionInfo {
  id: string | null;
  userId: string;
  provider: SubscriptionProvider;
  plan: SubscriptionPlan;
  status: SubscriptionStatus;
  active: boolean;
  premium: boolean;
  startedAt: string;
  expiresAt: string | null;
  createdAt: string;
  productId: string | null;
  entitlementId: string | null;
  billingPeriod: SubscriptionBillingPeriod | null;
  willRenew: boolean;
  inGracePeriod: boolean;
  gracePeriodExpiresAt: string | null;
  environment: SubscriptionEnvironment | null;
  managementUrl: string | null;
  managedExternally: boolean;
}

export interface IapProductDefinition {
  productId: IapProductId;
  packageIdentifier: string;
  billingPeriod: SubscriptionBillingPeriod;
  title: string;
  description: string;
  fallbackPriceString: string;
  fallbackPrice: number;
  fallbackCurrencyCode: string;
  isRecommended?: boolean;
}

export interface PaywallPackageOption {
  identifier: string;
  productId: string;
  billingPeriod: SubscriptionBillingPeriod;
  title: string;
  description: string;
  price: number;
  priceString: string;
  currencyCode: string;
  monthlyEquivalentString: string | null;
  savingsPercent: number | null;
  introPriceLabel: string | null;
  isRecommended: boolean;
  isFallback?: boolean;
  rawPackage?: unknown;
}

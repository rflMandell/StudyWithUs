import type {
  IapProductDefinition,
  PremiumFeatureKey,
  SubscriptionBillingPeriod,
  SubscriptionInfo,
  SubscriptionProvider,
} from '../types/subscription';

export const IAP_ENTITLEMENT_ID = 'premium';

export const IAP_OFFERING_ID = 'default';

export const IAP_PRODUCT_IDS = {
  MONTHLY: 'studywithus_pro_monthly',
  ANNUAL: 'studywithus_pro_annual',
} as const;

export const IAP_FALLBACK_PRODUCTS: readonly IapProductDefinition[] = [
  {
    productId: IAP_PRODUCT_IDS.MONTHLY,
    packageIdentifier: '$rc_monthly',
    billingPeriod: 'MONTHLY',
    title: 'Pro Mensal',
    description: 'Acesso completo aos recursos Pro com cobrança mensal.',
    fallbackPriceString: 'R$ 19,90',
    fallbackPrice: 19.9,
    fallbackCurrencyCode: 'BRL',
  },
  {
    productId: IAP_PRODUCT_IDS.ANNUAL,
    packageIdentifier: '$rc_annual',
    billingPeriod: 'ANNUAL',
    title: 'Pro Anual',
    description: 'Acesso completo aos recursos Pro com desconto no plano anual.',
    fallbackPriceString: 'R$ 159,90',
    fallbackPrice: 159.9,
    fallbackCurrencyCode: 'BRL',
    isRecommended: true,
  },
] as const;

function parseValidTimestamp(value: string | null | undefined): number | null {
  if (!value) {
    return null;
  }
  const timestamp = new Date(value).getTime();
  return Number.isNaN(timestamp) ? null : timestamp;
}

export function isSubscriptionInGracePeriod(
  sub: SubscriptionInfo | null | undefined,
  now: Date = new Date()
): boolean {
  if (!sub) {
    return false;
  }
  const nowMs = now.getTime();
  if (Number.isNaN(nowMs)) {
    return false;
  }

  const graceExpiryMs = parseValidTimestamp(sub.gracePeriodExpiresAt);
  if (sub.inGracePeriod) {
    return graceExpiryMs === null ? true : graceExpiryMs > nowMs;
  }

  if (sub.status === 'PAST_DUE' && graceExpiryMs !== null) {
    return graceExpiryMs > nowMs;
  }

  return false;
}

export function isSubscriptionPremium(
  sub: SubscriptionInfo | null | undefined,
  now: Date = new Date()
): boolean {
  if (!sub || sub.plan !== 'PREMIUM') {
    return false;
  }

  const nowMs = now.getTime();
  if (Number.isNaN(nowMs)) {
    return false;
  }

  if (sub.status === 'EXPIRED' || sub.status === 'PENDING') {
    return false;
  }

  const inGrace = isSubscriptionInGracePeriod(sub, now);
  const expiresAtMs = parseValidTimestamp(sub.expiresAt);
  if (expiresAtMs !== null && expiresAtMs <= nowMs && !inGrace) {
    return false;
  }

  if (sub.premium === true) {
    return true;
  }

  return (
    sub.active === true &&
    (sub.status === 'ACTIVE' || (sub.status === 'PAST_DUE' && inGrace))
  );
}

export function calculateAnnualSavingsPercent(
  monthlyPrice: number,
  annualPrice: number
): number | null {
  if (
    !Number.isFinite(monthlyPrice) ||
    !Number.isFinite(annualPrice) ||
    monthlyPrice <= 0 ||
    annualPrice <= 0
  ) {
    return null;
  }

  const yearlyAtMonthlyRate = monthlyPrice * 12;
  if (annualPrice >= yearlyAtMonthlyRate) {
    return null;
  }

  const percent = Math.round((1 - annualPrice / yearlyAtMonthlyRate) * 100);
  if (percent < 1) {
    return null;
  }

  return Math.min(99, percent);
}

export function inferBillingPeriodFromProductId(
  productId: string | null | undefined
): SubscriptionBillingPeriod {
  if (!productId) {
    return 'UNKNOWN';
  }
  const normalized = productId.trim().toLowerCase();
  if (normalized.includes('annual') || normalized.includes('yearly')) {
    return 'ANNUAL';
  }
  if (normalized.includes('monthly') || normalized.includes('month')) {
    return 'MONTHLY';
  }
  if (normalized.includes('lifetime')) {
    return 'LIFETIME';
  }
  return 'UNKNOWN';
}

export function formatBillingPeriodLabel(
  period: SubscriptionBillingPeriod | null | undefined
): string {
  switch (period) {
    case 'MONTHLY':
      return 'Mensal';
    case 'ANNUAL':
      return 'Anual';
    case 'LIFETIME':
      return 'Vitalício';
    case 'UNKNOWN':
    default:
      return 'Plano Pro';
  }
}

export function formatSubscriptionProviderLabel(
  provider: SubscriptionProvider | null | undefined
): string {
  switch (provider) {
    case 'APPLE_APP_STORE':
      return 'App Store';
    case 'GOOGLE_PLAY':
      return 'Google Play';
    case 'STRIPE':
      return 'Web (Stripe)';
    case 'MERCADOPAGO':
      return 'Mercado Pago';
    case 'REVENUECAT':
      return 'RevenueCat';
    case 'MOCK':
      return 'Gratuito/Mock';
    default:
      return 'Gratuito';
  }
}

export function hasPremiumFeature(
  sub: SubscriptionInfo | null | undefined,
  feature: PremiumFeatureKey,
  now: Date = new Date()
): boolean {
  switch (feature) {
    case 'advanced_analytics':
    case 'premium_cosmetics':
    case 'unlimited_communities':
    case 'custom_pomodoro_presets':
      return isSubscriptionPremium(sub, now);
  }
}

import { describe, expect, it } from 'vitest';
import type { PremiumFeatureKey, SubscriptionInfo } from '../types/subscription';
import {
  IAP_ENTITLEMENT_ID,
  IAP_FALLBACK_PRODUCTS,
  IAP_OFFERING_ID,
  IAP_PRODUCT_IDS,
  calculateAnnualSavingsPercent,
  formatBillingPeriodLabel,
  formatSubscriptionProviderLabel,
  hasPremiumFeature,
  inferBillingPeriodFromProductId,
  isSubscriptionInGracePeriod,
  isSubscriptionPremium,
} from '../utils/subscription';

const NOW = new Date('2026-06-15T12:00:00.000Z');
const FUTURE = '2026-07-15T12:00:00.000Z';
const PAST = '2026-05-15T12:00:00.000Z';

function buildSubscription(overrides: Partial<SubscriptionInfo> = {}): SubscriptionInfo {
  return {
    id: 'sub-1',
    userId: 'user-1',
    provider: 'REVENUECAT',
    plan: 'PREMIUM',
    status: 'ACTIVE',
    active: true,
    premium: true,
    startedAt: '2026-01-15T12:00:00.000Z',
    expiresAt: FUTURE,
    createdAt: '2026-01-15T12:00:00.000Z',
    productId: IAP_PRODUCT_IDS.MONTHLY,
    entitlementId: IAP_ENTITLEMENT_ID,
    billingPeriod: 'MONTHLY',
    willRenew: true,
    inGracePeriod: false,
    gracePeriodExpiresAt: null,
    environment: 'PRODUCTION',
    managementUrl: null,
    managedExternally: true,
    ...overrides,
  };
}

describe('subscription constants', () => {
  it('defines expected IAP constants and BRL fallback products', () => {
    expect(IAP_ENTITLEMENT_ID).toBe('premium');
    expect(IAP_OFFERING_ID).toBe('default');
    expect(IAP_PRODUCT_IDS).toEqual({
      MONTHLY: 'studywithus_pro_monthly',
      ANNUAL: 'studywithus_pro_annual',
    });
    expect(IAP_FALLBACK_PRODUCTS).toHaveLength(2);
    expect(IAP_FALLBACK_PRODUCTS[0]).toMatchObject({
      productId: 'studywithus_pro_monthly',
      packageIdentifier: '$rc_monthly',
      billingPeriod: 'MONTHLY',
      fallbackPrice: 19.9,
      fallbackPriceString: 'R$ 19,90',
      fallbackCurrencyCode: 'BRL',
    });
    expect(IAP_FALLBACK_PRODUCTS[1]).toMatchObject({
      productId: 'studywithus_pro_annual',
      packageIdentifier: '$rc_annual',
      billingPeriod: 'ANNUAL',
      fallbackPrice: 159.9,
      fallbackPriceString: 'R$ 159,90',
      fallbackCurrencyCode: 'BRL',
      isRecommended: true,
    });
  });
});

describe('isSubscriptionInGracePeriod', () => {
  it('returns false for null or undefined', () => {
    expect(isSubscriptionInGracePeriod(null, NOW)).toBe(false);
    expect(isSubscriptionInGracePeriod(undefined, NOW)).toBe(false);
  });

  it('returns true when inGracePeriod flag is set without an expiry timestamp', () => {
    const sub = buildSubscription({
      status: 'PAST_DUE',
      inGracePeriod: true,
      gracePeriodExpiresAt: null,
    });
    expect(isSubscriptionInGracePeriod(sub, NOW)).toBe(true);
  });

  it('returns true when inGracePeriod flag is set and gracePeriodExpiresAt is in the future', () => {
    const sub = buildSubscription({
      status: 'PAST_DUE',
      inGracePeriod: true,
      gracePeriodExpiresAt: FUTURE,
    });
    expect(isSubscriptionInGracePeriod(sub, NOW)).toBe(true);
  });

  it('returns false when inGracePeriod flag is set but gracePeriodExpiresAt is in the past', () => {
    const sub = buildSubscription({
      status: 'PAST_DUE',
      inGracePeriod: true,
      gracePeriodExpiresAt: PAST,
    });
    expect(isSubscriptionInGracePeriod(sub, NOW)).toBe(false);
  });

  it('returns true when status is PAST_DUE and gracePeriodExpiresAt is in the future even if flag is false', () => {
    const sub = buildSubscription({
      status: 'PAST_DUE',
      inGracePeriod: false,
      gracePeriodExpiresAt: FUTURE,
    });
    expect(isSubscriptionInGracePeriod(sub, NOW)).toBe(true);
  });

  it('returns false when status is PAST_DUE and gracePeriodExpiresAt is expired or invalid', () => {
    expect(
      isSubscriptionInGracePeriod(
        buildSubscription({
          status: 'PAST_DUE',
          inGracePeriod: false,
          gracePeriodExpiresAt: PAST,
        }),
        NOW
      )
    ).toBe(false);

    expect(
      isSubscriptionInGracePeriod(
        buildSubscription({
          status: 'PAST_DUE',
          inGracePeriod: false,
          gracePeriodExpiresAt: 'not-a-date',
        }),
        NOW
      )
    ).toBe(false);
  });

  it('returns false for active non-grace subscriptions even with a future grace timestamp', () => {
    const sub = buildSubscription({
      status: 'ACTIVE',
      inGracePeriod: false,
      gracePeriodExpiresAt: FUTURE,
    });
    expect(isSubscriptionInGracePeriod(sub, NOW)).toBe(false);
  });

  it('returns false when now is invalid or gracePeriodExpiresAt equals now', () => {
    const sub = buildSubscription({
      status: 'PAST_DUE',
      inGracePeriod: true,
      gracePeriodExpiresAt: NOW.toISOString(),
    });
    expect(isSubscriptionInGracePeriod(sub, NOW)).toBe(false);
    expect(isSubscriptionInGracePeriod(sub, new Date('invalid'))).toBe(false);
  });
});

describe('isSubscriptionPremium', () => {
  it('returns false for null, undefined, or free plan', () => {
    expect(isSubscriptionPremium(null, NOW)).toBe(false);
    expect(isSubscriptionPremium(undefined, NOW)).toBe(false);
    expect(isSubscriptionPremium(buildSubscription({ plan: 'FREE' }), NOW)).toBe(false);
  });

  it('returns true for active premium subscription', () => {
    expect(isSubscriptionPremium(buildSubscription(), NOW)).toBe(true);
    expect(
      isSubscriptionPremium(buildSubscription({ premium: false, active: true, status: 'ACTIVE' }), NOW)
    ).toBe(true);
  });

  it('returns true for lifetime premium subscription with null expiresAt', () => {
    const sub = buildSubscription({
      billingPeriod: 'LIFETIME',
      expiresAt: null,
      status: 'ACTIVE',
      active: true,
      premium: true,
    });
    expect(isSubscriptionPremium(sub, NOW)).toBe(true);
  });

  it('handles canceled subscriptions based on active period', () => {
    expect(
      isSubscriptionPremium(
        buildSubscription({
          status: 'CANCELED',
          active: false,
          premium: false,
          expiresAt: FUTURE,
        }),
        NOW
      )
    ).toBe(false);

    expect(
      isSubscriptionPremium(
        buildSubscription({
          status: 'CANCELED',
          active: true,
          premium: true,
          willRenew: false,
          expiresAt: FUTURE,
        }),
        NOW
      )
    ).toBe(true);

    expect(
      isSubscriptionPremium(
        buildSubscription({
          status: 'CANCELED',
          active: true,
          premium: true,
          willRenew: false,
          expiresAt: PAST,
        }),
        NOW
      )
    ).toBe(false);
  });

  it('returns false for expired or pending subscriptions even with stale flags', () => {
    expect(
      isSubscriptionPremium(
        buildSubscription({
          status: 'EXPIRED',
          active: true,
          premium: true,
          expiresAt: FUTURE,
        }),
        NOW
      )
    ).toBe(false);

    expect(
      isSubscriptionPremium(
        buildSubscription({
          status: 'PENDING',
          active: true,
          premium: true,
          expiresAt: FUTURE,
        }),
        NOW
      )
    ).toBe(false);

    expect(
      isSubscriptionPremium(
        buildSubscription({
          status: 'ACTIVE',
          active: true,
          premium: true,
          expiresAt: PAST,
        }),
        NOW
      )
    ).toBe(false);
  });

  it('handles grace period active vs expired for PAST_DUE subscriptions', () => {
    const activeGrace = buildSubscription({
      status: 'PAST_DUE',
      active: true,
      premium: false,
      expiresAt: PAST,
      inGracePeriod: true,
      gracePeriodExpiresAt: FUTURE,
    });
    expect(isSubscriptionPremium(activeGrace, NOW)).toBe(true);

    const expiredGrace = buildSubscription({
      status: 'PAST_DUE',
      active: true,
      premium: true,
      expiresAt: PAST,
      inGracePeriod: true,
      gracePeriodExpiresAt: PAST,
    });
    expect(isSubscriptionPremium(expiredGrace, NOW)).toBe(false);

    const pastDueNoGrace = buildSubscription({
      status: 'PAST_DUE',
      active: true,
      premium: false,
      expiresAt: PAST,
      inGracePeriod: false,
      gracePeriodExpiresAt: null,
    });
    expect(isSubscriptionPremium(pastDueNoGrace, NOW)).toBe(false);

    const pastDueInactive = buildSubscription({
      status: 'PAST_DUE',
      active: false,
      premium: false,
      expiresAt: PAST,
      inGracePeriod: true,
      gracePeriodExpiresAt: FUTURE,
    });
    expect(isSubscriptionPremium(pastDueInactive, NOW)).toBe(false);
  });

  it('handles invalid now Date, exact expiresAt === now, and invalid expiresAt string', () => {
    expect(isSubscriptionPremium(buildSubscription(), new Date('invalid'))).toBe(false);
    expect(
      isSubscriptionPremium(buildSubscription({ expiresAt: NOW.toISOString() }), NOW)
    ).toBe(false);
    expect(
      isSubscriptionPremium(buildSubscription({ expiresAt: 'not-a-valid-date' }), NOW)
    ).toBe(true);
    expect(
      isSubscriptionPremium(
        buildSubscription({
          expiresAt: 'not-a-valid-date',
          status: 'ACTIVE',
          active: false,
          premium: false,
        }),
        NOW
      )
    ).toBe(false);
  });
});

describe('calculateAnnualSavingsPercent', () => {
  it('calculates rounded savings percentage for valid discounted plans', () => {
    expect(calculateAnnualSavingsPercent(19.9, 159.9)).toBe(33);
    expect(calculateAnnualSavingsPercent(10, 60)).toBe(50);
    expect(calculateAnnualSavingsPercent(10, 119)).toBe(1);
  });

  it('clamps extreme discounts to 99', () => {
    expect(calculateAnnualSavingsPercent(100, 0.5)).toBe(99);
  });

  it('returns null for invalid, non-positive, or non-discounted prices', () => {
    expect(calculateAnnualSavingsPercent(0, 100)).toBeNull();
    expect(calculateAnnualSavingsPercent(20, 0)).toBeNull();
    expect(calculateAnnualSavingsPercent(-20, 100)).toBeNull();
    expect(calculateAnnualSavingsPercent(20, -100)).toBeNull();
    expect(calculateAnnualSavingsPercent(Number.NaN, 100)).toBeNull();
    expect(calculateAnnualSavingsPercent(20, Number.POSITIVE_INFINITY)).toBeNull();
    expect(calculateAnnualSavingsPercent(10, 120)).toBeNull();
    expect(calculateAnnualSavingsPercent(10, 150)).toBeNull();
    expect(calculateAnnualSavingsPercent(100, 1199)).toBeNull();
  });
});

describe('inferBillingPeriodFromProductId', () => {
  it('infers billing period from product identifiers', () => {
    expect(inferBillingPeriodFromProductId('studywithus_pro_annual')).toBe('ANNUAL');
    expect(inferBillingPeriodFromProductId('PRO_YEARLY_V2')).toBe('ANNUAL');
    expect(inferBillingPeriodFromProductId('studywithus_pro_monthly')).toBe('MONTHLY');
    expect(inferBillingPeriodFromProductId('plan_1_month')).toBe('MONTHLY');
    expect(inferBillingPeriodFromProductId('studywithus_lifetime')).toBe('LIFETIME');
    expect(inferBillingPeriodFromProductId('  Pro_Annual_Offer  ')).toBe('ANNUAL');
    expect(inferBillingPeriodFromProductId('  Monthly_vs_Annual  ')).toBe('ANNUAL');
    expect(inferBillingPeriodFromProductId('  Month_Lifetime_Bundle  ')).toBe('MONTHLY');
    expect(inferBillingPeriodFromProductId('custom_tier')).toBe('UNKNOWN');
    expect(inferBillingPeriodFromProductId('')).toBe('UNKNOWN');
    expect(inferBillingPeriodFromProductId(null)).toBe('UNKNOWN');
    expect(inferBillingPeriodFromProductId(undefined)).toBe('UNKNOWN');
  });
});

describe('labels', () => {
  it('formats billing period labels in pt-BR', () => {
    expect(formatBillingPeriodLabel('MONTHLY')).toBe('Mensal');
    expect(formatBillingPeriodLabel('ANNUAL')).toBe('Anual');
    expect(formatBillingPeriodLabel('LIFETIME')).toBe('Vitalício');
    expect(formatBillingPeriodLabel('UNKNOWN')).toBe('Plano Pro');
    expect(formatBillingPeriodLabel(null)).toBe('Plano Pro');
    expect(formatBillingPeriodLabel(undefined)).toBe('Plano Pro');
  });

  it('formats subscription provider labels in pt-BR', () => {
    expect(formatSubscriptionProviderLabel('APPLE_APP_STORE')).toBe('App Store');
    expect(formatSubscriptionProviderLabel('GOOGLE_PLAY')).toBe('Google Play');
    expect(formatSubscriptionProviderLabel('STRIPE')).toBe('Web (Stripe)');
    expect(formatSubscriptionProviderLabel('MERCADOPAGO')).toBe('Mercado Pago');
    expect(formatSubscriptionProviderLabel('REVENUECAT')).toBe('RevenueCat');
    expect(formatSubscriptionProviderLabel('MOCK')).toBe('Gratuito/Mock');
    expect(formatSubscriptionProviderLabel(null)).toBe('Gratuito');
    expect(formatSubscriptionProviderLabel(undefined)).toBe('Gratuito');
  });
});

describe('hasPremiumFeature', () => {
  const features: PremiumFeatureKey[] = [
    'advanced_analytics',
    'premium_cosmetics',
    'unlimited_communities',
    'custom_pomodoro_presets',
  ];

  it('grants all four features for active premium subscriptions', () => {
    const sub = buildSubscription();
    for (const feature of features) {
      expect(hasPremiumFeature(sub, feature, NOW)).toBe(true);
    }
  });

  it('denies all four features for free, canceled, expired, or missing subscriptions', () => {
    const free = buildSubscription({ plan: 'FREE' });
    const expired = buildSubscription({ status: 'EXPIRED', active: false, premium: false });
    const canceled = buildSubscription({ status: 'CANCELED', active: false, premium: false });
    for (const feature of features) {
      expect(hasPremiumFeature(null, feature, NOW)).toBe(false);
      expect(hasPremiumFeature(free, feature, NOW)).toBe(false);
      expect(hasPremiumFeature(expired, feature, NOW)).toBe(false);
      expect(hasPremiumFeature(canceled, feature, NOW)).toBe(false);
    }
  });
});

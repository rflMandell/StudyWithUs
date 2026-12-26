import { Platform } from 'react-native';
import Purchases, {
  type CustomerInfo,
  PACKAGE_TYPE,
  PURCHASES_ERROR_CODE,
  type PurchasesEntitlementInfo,
  type PurchasesPackage,
} from 'react-native-purchases';
import { IAP_ENTITLEMENT_ID, IAP_OFFERING_ID } from '@studywithus/shared/utils';

import {
  __resetIapServiceForTests,
  buildFallbackPaywallPackages,
  configureRevenueCat,
  extractEntitlementSnapshot,
  fetchPaywallPackages,
  getRevenueCatApiKey,
  getRevenueCatEntitlementId,
  identifyRevenueCatUser,
  isRevenueCatConfigured,
  isRevenueCatSupported,
  logOutRevenueCatUser,
  purchasePaywallPackage,
  restoreIapPurchases,
  subscribeCustomerInfoUpdates,
} from '@/services/iapService';

type PurchasesMockHelpers = {
  __resetMockPurchases: () => void;
  __setMockCustomerInfo: (info: Record<string, unknown>) => void;
  __setMockOfferings: (offerings: Record<string, unknown>) => void;
  __setMockIsAnonymous: (value: boolean) => void;
  __emitCustomerInfoUpdate: (info?: Record<string, unknown>) => void;
};

const purchasesMock = jest.requireMock('react-native-purchases') as PurchasesMockHelpers;
const mockedPurchases = jest.mocked(Purchases);

function setPlatformOS(os: 'ios' | 'android' | 'web') {
  Object.defineProperty(Platform, 'OS', {
    value: os,
    configurable: true,
  });
}

function makeEntitlement(
  overrides: Partial<PurchasesEntitlementInfo> = {},
): PurchasesEntitlementInfo {
  const futureDate = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();
  return {
    identifier: 'premium',
    isActive: true,
    willRenew: true,
    periodType: 'NORMAL',
    latestPurchaseDate: '2026-01-01T00:00:00.000Z',
    latestPurchaseDateMillis: Date.parse('2026-01-01T00:00:00.000Z'),
    originalPurchaseDate: '2026-01-01T00:00:00.000Z',
    originalPurchaseDateMillis: Date.parse('2026-01-01T00:00:00.000Z'),
    expirationDate: futureDate,
    expirationDateMillis: Date.parse(futureDate),
    store: 'APP_STORE',
    productIdentifier: 'studywithus_pro_annual',
    productPlanIdentifier: null,
    isSandbox: false,
    unsubscribeDetectedAt: null,
    unsubscribeDetectedAtMillis: null,
    billingIssueDetectedAt: null,
    billingIssueDetectedAtMillis: null,
    ownershipType: 'PURCHASED',
    verification: 'NOT_REQUESTED',
    ...overrides,
  } as PurchasesEntitlementInfo;
}

function makeCustomerInfo(options?: {
  active?: Record<string, PurchasesEntitlementInfo>;
  all?: Record<string, PurchasesEntitlementInfo>;
  managementURL?: string | null;
}): CustomerInfo {
  return {
    entitlements: {
      active: options?.active ?? {},
      all: options?.all ?? options?.active ?? {},
      verification: 'NOT_REQUESTED',
    },
    activeSubscriptions: [],
    allPurchasedProductIdentifiers: [],
    latestExpirationDate: null,
    firstSeen: '2026-01-01T00:00:00.000Z',
    originalAppUserId: 'user-1',
    requestDate: '2026-01-01T00:00:00.000Z',
    allExpirationDates: {},
    allPurchaseDates: {},
    originalApplicationVersion: null,
    originalPurchaseDate: null,
    managementURL: options?.managementURL ?? null,
    nonSubscriptionTransactions: [],
    subscriptionsByProductIdentifier: {},
  } as unknown as CustomerInfo;
}

function makePurchasesPackage(
  overrides: {
    identifier?: string;
    packageType?: PACKAGE_TYPE;
    productId?: string;
    title?: string;
    description?: string;
    price?: number;
    priceString?: string;
    currencyCode?: string;
    pricePerMonthString?: string | null;
    introPrice?: PurchasesPackage['product']['introPrice'];
  } = {},
): PurchasesPackage {
  return {
    identifier: overrides.identifier ?? '$rc_monthly',
    packageType: overrides.packageType ?? PACKAGE_TYPE.MONTHLY,
    offeringIdentifier: IAP_OFFERING_ID,
    presentedOfferingContext: {
      offeringIdentifier: IAP_OFFERING_ID,
      placementIdentifier: null,
      targetingContext: null,
    },
    product: {
      identifier: overrides.productId ?? 'studywithus_pro_monthly',
      title: overrides.title ?? 'Pro Mensal',
      description: overrides.description ?? 'Acesso mensal ao StudyWithUs Pro.',
      price: overrides.price ?? 20,
      priceString: overrides.priceString ?? 'R$ 20,00',
      currencyCode: overrides.currencyCode ?? 'BRL',
      pricePerMonthString: overrides.pricePerMonthString ?? null,
      introPrice: overrides.introPrice ?? null,
    },
  } as unknown as PurchasesPackage;
}

describe('iapService', () => {
  const originalPlatformOS = Platform.OS;
  const originalIosKey = process.env.EXPO_PUBLIC_REVENUECAT_IOS_API_KEY;
  const originalAndroidKey = process.env.EXPO_PUBLIC_REVENUECAT_ANDROID_API_KEY;
  const originalEntitlementId = process.env.EXPO_PUBLIC_REVENUECAT_ENTITLEMENT_ID;

  beforeEach(() => {
    __resetIapServiceForTests();
    purchasesMock.__resetMockPurchases();
    setPlatformOS('ios');
    delete process.env.EXPO_PUBLIC_REVENUECAT_IOS_API_KEY;
    delete process.env.EXPO_PUBLIC_REVENUECAT_ANDROID_API_KEY;
    delete process.env.EXPO_PUBLIC_REVENUECAT_ENTITLEMENT_ID;
  });

  afterEach(() => {
    setPlatformOS(originalPlatformOS as 'ios' | 'android' | 'web');
    if (originalIosKey === undefined) {
      delete process.env.EXPO_PUBLIC_REVENUECAT_IOS_API_KEY;
    } else {
      process.env.EXPO_PUBLIC_REVENUECAT_IOS_API_KEY = originalIosKey;
    }
    if (originalAndroidKey === undefined) {
      delete process.env.EXPO_PUBLIC_REVENUECAT_ANDROID_API_KEY;
    } else {
      process.env.EXPO_PUBLIC_REVENUECAT_ANDROID_API_KEY = originalAndroidKey;
    }
    if (originalEntitlementId === undefined) {
      delete process.env.EXPO_PUBLIC_REVENUECAT_ENTITLEMENT_ID;
    } else {
      process.env.EXPO_PUBLIC_REVENUECAT_ENTITLEMENT_ID = originalEntitlementId;
    }
    jest.restoreAllMocks();
  });

  describe('environment helpers', () => {
    it('returns iOS and Android RevenueCat API keys trimmed or null when absent', () => {
      setPlatformOS('ios');
      expect(getRevenueCatApiKey()).toBeNull();
      process.env.EXPO_PUBLIC_REVENUECAT_IOS_API_KEY = '  appl_test_key_123  ';
      expect(getRevenueCatApiKey()).toBe('appl_test_key_123');

      setPlatformOS('android');
      expect(getRevenueCatApiKey()).toBeNull();
      process.env.EXPO_PUBLIC_REVENUECAT_ANDROID_API_KEY = '  goog_test_key_456  ';
      expect(getRevenueCatApiKey()).toBe('goog_test_key_456');

      setPlatformOS('web');
      expect(getRevenueCatApiKey()).toBeNull();
    });

    it('returns configured entitlement id or falls back to IAP_ENTITLEMENT_ID', () => {
      expect(getRevenueCatEntitlementId()).toBe(IAP_ENTITLEMENT_ID);
      process.env.EXPO_PUBLIC_REVENUECAT_ENTITLEMENT_ID = '  pro_access  ';
      expect(getRevenueCatEntitlementId()).toBe('pro_access');
    });

    it('checks isRevenueCatSupported based on platform and configured key', () => {
      setPlatformOS('ios');
      expect(isRevenueCatSupported()).toBe(false);

      process.env.EXPO_PUBLIC_REVENUECAT_IOS_API_KEY = 'appl_key';
      expect(isRevenueCatSupported()).toBe(true);

      setPlatformOS('android');
      expect(isRevenueCatSupported()).toBe(false);

      process.env.EXPO_PUBLIC_REVENUECAT_ANDROID_API_KEY = 'goog_key';
      expect(isRevenueCatSupported()).toBe(true);

      setPlatformOS('web');
      expect(isRevenueCatSupported()).toBe(false);
    });
  });

  describe('configureRevenueCat', () => {
    it('returns false when API key is missing', async () => {
      const configured = await configureRevenueCat('user-1');
      expect(configured).toBe(false);
      expect(isRevenueCatConfigured()).toBe(false);
      expect(mockedPurchases.configure).not.toHaveBeenCalled();
    });

    it('configures RevenueCat once and is idempotent on subsequent calls', async () => {
      process.env.EXPO_PUBLIC_REVENUECAT_IOS_API_KEY = 'appl_key_once';

      const first = await configureRevenueCat('  user-42  ');
      const second = await configureRevenueCat('user-99');

      expect(first).toBe(true);
      expect(second).toBe(true);
      expect(isRevenueCatConfigured()).toBe(true);
      expect(mockedPurchases.configure).toHaveBeenCalledTimes(1);
      expect(mockedPurchases.configure).toHaveBeenCalledWith({
        apiKey: 'appl_key_once',
        appUserID: 'user-42',
      });
    });
  });

  describe('identifyRevenueCatUser', () => {
    it('calls Purchases.logIn(userId) and extracts the entitlement snapshot', async () => {
      process.env.EXPO_PUBLIC_REVENUECAT_IOS_API_KEY = 'appl_key_id';
      const futureExpiry = new Date(Date.now() + 60 * 24 * 60 * 60 * 1000).toISOString();
      const info = makeCustomerInfo({
        active: {
          premium: makeEntitlement({
            store: 'APP_STORE',
            productIdentifier: 'studywithus_pro_annual',
            expirationDate: futureExpiry,
            willRenew: true,
          }),
        },
        managementURL: 'https://apps.apple.com/account/subscriptions',
      });

      mockedPurchases.logIn.mockResolvedValueOnce({
        customerInfo: info,
        created: false,
      });

      const snapshot = await identifyRevenueCatUser('  user-abc  ');

      expect(mockedPurchases.logIn).toHaveBeenCalledWith('user-abc');
      expect(snapshot).toEqual({
        isPremium: true,
        entitlementId: 'premium',
        productId: 'studywithus_pro_annual',
        billingPeriod: 'ANNUAL',
        willRenew: true,
        isInGracePeriod: false,
        expiresAt: futureExpiry,
        gracePeriodExpiresAt: null,
        managementUrl: 'https://apps.apple.com/account/subscriptions',
        provider: 'APPLE_APP_STORE',
      });
    });

    it('returns null when userId is blank or API key is missing', async () => {
      expect(await identifyRevenueCatUser('   ')).toBeNull();
      expect(await identifyRevenueCatUser('user-1')).toBeNull();
      expect(mockedPurchases.logIn).not.toHaveBeenCalled();
    });
  });

  describe('logOutRevenueCatUser', () => {
    it('skips Purchases.logOut when the current user is anonymous', async () => {
      process.env.EXPO_PUBLIC_REVENUECAT_IOS_API_KEY = 'appl_key_anon';
      await configureRevenueCat('user-1');
      purchasesMock.__setMockIsAnonymous(true);

      await logOutRevenueCatUser();

      expect(mockedPurchases.isAnonymous).toHaveBeenCalledTimes(1);
      expect(mockedPurchases.logOut).not.toHaveBeenCalled();
    });

    it('calls Purchases.logOut when the current user is authenticated', async () => {
      process.env.EXPO_PUBLIC_REVENUECAT_IOS_API_KEY = 'appl_key_auth';
      await configureRevenueCat('user-1');
      purchasesMock.__setMockIsAnonymous(false);

      await logOutRevenueCatUser();

      expect(mockedPurchases.isAnonymous).toHaveBeenCalledTimes(1);
      expect(mockedPurchases.logOut).toHaveBeenCalledTimes(1);
    });
  });

  describe('extractEntitlementSnapshot', () => {
    it('extracts active App Store annual subscription with willRenew true', () => {
      const expiresAt = new Date(Date.now() + 90 * 24 * 60 * 60 * 1000).toISOString();
      const info = makeCustomerInfo({
        active: {
          premium: makeEntitlement({
            store: 'APP_STORE',
            productIdentifier: 'studywithus_pro_annual',
            willRenew: true,
            expirationDate: expiresAt,
          }),
        },
        managementURL: 'https://apps.apple.com/account/subscriptions',
      });

      expect(extractEntitlementSnapshot(info)).toEqual({
        isPremium: true,
        entitlementId: 'premium',
        productId: 'studywithus_pro_annual',
        billingPeriod: 'ANNUAL',
        willRenew: true,
        isInGracePeriod: false,
        expiresAt,
        gracePeriodExpiresAt: null,
        managementUrl: 'https://apps.apple.com/account/subscriptions',
        provider: 'APPLE_APP_STORE',
      });
    });

    it('extracts active Google Play monthly subscription with auto-renew disabled', () => {
      const expiresAt = new Date(Date.now() + 15 * 24 * 60 * 60 * 1000).toISOString();
      const info = makeCustomerInfo({
        active: {
          premium: makeEntitlement({
            store: 'PLAY_STORE',
            productIdentifier: 'studywithus_pro_monthly',
            willRenew: false,
            expirationDate: expiresAt,
          }),
        },
        managementURL: 'https://play.google.com/store/account/subscriptions',
      });

      expect(extractEntitlementSnapshot(info)).toEqual({
        isPremium: true,
        entitlementId: 'premium',
        productId: 'studywithus_pro_monthly',
        billingPeriod: 'MONTHLY',
        willRenew: false,
        isInGracePeriod: false,
        expiresAt,
        gracePeriodExpiresAt: null,
        managementUrl: 'https://play.google.com/store/account/subscriptions',
        provider: 'GOOGLE_PLAY',
      });
    });

    it('treats billing issue with future expiration date as grace period and still Premium', () => {
      const futureGraceExpiry = new Date(Date.now() + 5 * 24 * 60 * 60 * 1000).toISOString();
      const billingIssueAt = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
      const info = makeCustomerInfo({
        active: {},
        all: {
          premium: makeEntitlement({
            isActive: false,
            willRenew: true,
            store: 'APP_STORE',
            productIdentifier: 'studywithus_pro_monthly',
            expirationDate: futureGraceExpiry,
            billingIssueDetectedAt: billingIssueAt,
          }),
        },
      });

      const snapshot = extractEntitlementSnapshot(info);
      expect(snapshot.isPremium).toBe(true);
      expect(snapshot.isInGracePeriod).toBe(true);
      expect(snapshot.gracePeriodExpiresAt).toBe(futureGraceExpiry);
      expect(snapshot.provider).toBe('APPLE_APP_STORE');
    });

    it('marks expired entitlement as non-premium and not in grace period', () => {
      const pastDate = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
      const info = makeCustomerInfo({
        active: {},
        all: {
          premium: makeEntitlement({
            isActive: false,
            willRenew: false,
            expirationDate: pastDate,
            billingIssueDetectedAt: pastDate,
          }),
        },
      });

      const snapshot = extractEntitlementSnapshot(info);
      expect(snapshot.isPremium).toBe(false);
      expect(snapshot.isInGracePeriod).toBe(false);
      expect(snapshot.gracePeriodExpiresAt).toBeNull();
    });

    it('returns empty snapshot for null or missing customerInfo', () => {
      const expected = {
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
      };
      expect(extractEntitlementSnapshot(null)).toEqual(expected);
      expect(extractEntitlementSnapshot(undefined)).toEqual(expected);
    });
  });

  describe('fetchPaywallPackages', () => {
    it('falls back to buildFallbackPaywallPackages when RevenueCat is not configured', async () => {
      const result = await fetchPaywallPackages();
      expect(result.isFallback).toBe(true);
      expect(result.packages).toEqual(buildFallbackPaywallPackages());
      expect(mockedPurchases.getOfferings).not.toHaveBeenCalled();
    });

    it('maps real RevenueCat offering packages, computes savingsPercent, and recommends annual', async () => {
      process.env.EXPO_PUBLIC_REVENUECAT_IOS_API_KEY = 'appl_key_offer';
      await configureRevenueCat('user-1');

      const annualPkg = makePurchasesPackage({
        identifier: '$rc_annual',
        packageType: PACKAGE_TYPE.ANNUAL,
        productId: 'studywithus_pro_annual',
        title: 'StudyWithUs Pro Anual',
        description: 'Plano anual com desconto',
        price: 160,
        priceString: 'R$ 160,00',
        pricePerMonthString: 'R$ 13,33',
        introPrice: {
          price: 0,
          priceString: 'R$ 0,00',
          period: 'P7D',
          periodUnit: 'DAY',
          periodNumberOfUnits: 7,
          cycles: 1,
        },
      });
      const monthlyPkg = makePurchasesPackage({
        identifier: '$rc_monthly',
        packageType: PACKAGE_TYPE.MONTHLY,
        productId: 'studywithus_pro_monthly',
        title: 'StudyWithUs Pro Mensal',
        description: 'Plano mensal',
        price: 20,
        priceString: 'R$ 20,00',
      });

      purchasesMock.__setMockOfferings({
        all: {
          [IAP_OFFERING_ID]: {
            identifier: IAP_OFFERING_ID,
            availablePackages: [annualPkg, monthlyPkg],
            monthly: monthlyPkg,
            annual: annualPkg,
          },
        },
        current: null,
      });

      const result = await fetchPaywallPackages();
      expect(result.isFallback).toBe(false);
      expect(result.packages).toHaveLength(2);

      // Sorted with MONTHLY first, ANNUAL second
      expect(result.packages[0]).toMatchObject({
        identifier: '$rc_monthly',
        productId: 'studywithus_pro_monthly',
        billingPeriod: 'MONTHLY',
        price: 20,
        priceString: 'R$ 20,00',
        savingsPercent: null,
        isRecommended: false,
        isFallback: false,
        rawPackage: monthlyPkg,
      });

      // 1 - 160 / (20 * 12) = 1 - 160/240 = 33.33% -> 33%
      expect(result.packages[1]).toMatchObject({
        identifier: '$rc_annual',
        productId: 'studywithus_pro_annual',
        billingPeriod: 'ANNUAL',
        price: 160,
        priceString: 'R$ 160,00',
        monthlyEquivalentString: 'R$ 13,33/mês',
        savingsPercent: 33,
        introPriceLabel: 'Teste grátis de 7 dias',
        isRecommended: true,
        isFallback: false,
        rawPackage: annualPkg,
      });
    });

    it('falls back when offering is empty', async () => {
      process.env.EXPO_PUBLIC_REVENUECAT_IOS_API_KEY = 'appl_key_empty';
      await configureRevenueCat('user-1');

      purchasesMock.__setMockOfferings({
        all: { [IAP_OFFERING_ID]: { availablePackages: [] } },
        current: null,
      });

      const result = await fetchPaywallPackages();
      expect(result.isFallback).toBe(true);
      expect(result.packages).toEqual(buildFallbackPaywallPackages());
    });

    it('falls back when Purchases.getOfferings throws', async () => {
      process.env.EXPO_PUBLIC_REVENUECAT_IOS_API_KEY = 'appl_key_throw';
      await configureRevenueCat('user-1');
      mockedPurchases.getOfferings.mockRejectedValueOnce(new Error('network down'));

      const result = await fetchPaywallPackages();
      expect(result.isFallback).toBe(true);
      expect(result.packages).toEqual(buildFallbackPaywallPackages());
    });
  });

  describe('purchasePaywallPackage', () => {
    it('returns friendly pt-BR error when rawPackage is missing (fallback package)', async () => {
      const [fallbackPkg] = buildFallbackPaywallPackages();
      const result = await purchasePaywallPackage(fallbackPkg);

      expect(result.success).toBe(false);
      expect(result.cancelled).toBeUndefined();
      expect(result.error).toContain('indisponíveis neste ambiente');
      expect(mockedPurchases.purchasePackage).not.toHaveBeenCalled();
    });

    it('returns { success: true, snapshot } on successful purchase', async () => {
      const rawPackage = makePurchasesPackage({
        identifier: '$rc_annual',
        packageType: PACKAGE_TYPE.ANNUAL,
        productId: 'studywithus_pro_annual',
      });
      const expiresAt = new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString();
      const activeInfo = makeCustomerInfo({
        active: {
          premium: makeEntitlement({
            productIdentifier: 'studywithus_pro_annual',
            expirationDate: expiresAt,
            store: 'APP_STORE',
          }),
        },
      });
      mockedPurchases.purchasePackage.mockResolvedValueOnce({
        productIdentifier: 'studywithus_pro_annual',
        customerInfo: activeInfo,
        transaction: {
          transactionIdentifier: 'tx-1',
          productIdentifier: 'studywithus_pro_annual',
          purchaseDate: '2026-01-01T00:00:00.000Z',
          purchaseToken: null,
        },
      });

      const result = await purchasePaywallPackage({
        ...buildFallbackPaywallPackages()[1],
        isFallback: false,
        rawPackage,
      });

      expect(mockedPurchases.purchasePackage).toHaveBeenCalledWith(rawPackage);
      expect(result.success).toBe(true);
      expect(result.snapshot?.isPremium).toBe(true);
      expect(result.snapshot?.billingPeriod).toBe('ANNUAL');
    });

    it('returns { success: false, cancelled: true } on userCancelled flag or PURCHASE_CANCELLED_ERROR', async () => {
      const rawPackage = makePurchasesPackage();
      const option = { ...buildFallbackPaywallPackages()[0], rawPackage };

      mockedPurchases.purchasePackage.mockRejectedValueOnce({ userCancelled: true });
      expect(await purchasePaywallPackage(option)).toEqual({
        success: false,
        cancelled: true,
      });

      mockedPurchases.purchasePackage.mockRejectedValueOnce({
        code: PURCHASES_ERROR_CODE.PURCHASE_CANCELLED_ERROR,
      });
      expect(await purchasePaywallPackage(option)).toEqual({
        success: false,
        cancelled: true,
      });
    });

    it('maps network, payment pending, and store errors to friendly pt-BR messages', async () => {
      const rawPackage = makePurchasesPackage();
      const option = { ...buildFallbackPaywallPackages()[0], rawPackage };

      mockedPurchases.purchasePackage.mockRejectedValueOnce({
        code: PURCHASES_ERROR_CODE.NETWORK_ERROR,
      });
      const networkResult = await purchasePaywallPackage(option);
      expect(networkResult.success).toBe(false);
      expect(networkResult.error).toBe(
        'Sem conexão com a internet. Verifique sua rede e tente novamente.',
      );

      mockedPurchases.purchasePackage.mockRejectedValueOnce({
        code: PURCHASES_ERROR_CODE.PAYMENT_PENDING_ERROR,
      });
      const pendingResult = await purchasePaywallPackage(option);
      expect(pendingResult.error).toContain('Pagamento pendente de confirmação');

      mockedPurchases.purchasePackage.mockRejectedValueOnce({
        code: PURCHASES_ERROR_CODE.STORE_PROBLEM_ERROR,
      });
      const storeResult = await purchasePaywallPackage(option);
      expect(storeResult.error).toContain('problema temporário com a loja');
    });
  });

  describe('restoreIapPurchases', () => {
    it('returns restoredPremium: true when active entitlement is found', async () => {
      process.env.EXPO_PUBLIC_REVENUECAT_IOS_API_KEY = 'appl_key_restore';
      await configureRevenueCat('user-1');

      const info = makeCustomerInfo({
        active: {
          premium: makeEntitlement({
            productIdentifier: 'studywithus_pro_annual',
            store: 'APP_STORE',
          }),
        },
      });
      mockedPurchases.restorePurchases.mockResolvedValueOnce(info);

      const result = await restoreIapPurchases();
      expect(result.success).toBe(true);
      expect(result.restoredPremium).toBe(true);
      expect(result.snapshot?.isPremium).toBe(true);
    });

    it('returns success: true and restoredPremium: false when no active entitlement exists', async () => {
      process.env.EXPO_PUBLIC_REVENUECAT_IOS_API_KEY = 'appl_key_restore_none';
      await configureRevenueCat('user-1');
      mockedPurchases.restorePurchases.mockResolvedValueOnce(makeCustomerInfo());

      const result = await restoreIapPurchases();
      expect(result.success).toBe(true);
      expect(result.restoredPremium).toBe(false);
      expect(result.snapshot?.isPremium).toBe(false);
    });

    it('returns error result when restorePurchases rejects', async () => {
      process.env.EXPO_PUBLIC_REVENUECAT_IOS_API_KEY = 'appl_key_restore_err';
      await configureRevenueCat('user-1');
      mockedPurchases.restorePurchases.mockRejectedValueOnce({
        code: PURCHASES_ERROR_CODE.OFFLINE_CONNECTION_ERROR,
      });

      const result = await restoreIapPurchases();
      expect(result.success).toBe(false);
      expect(result.restoredPremium).toBe(false);
      expect(result.error).toBe(
        'Sem conexão com a internet. Verifique sua rede e tente novamente.',
      );
    });
  });

  describe('subscribeCustomerInfoUpdates', () => {
    it('emits extracted snapshots on customerInfo updates and unsubscribes cleanly', async () => {
      process.env.EXPO_PUBLIC_REVENUECAT_IOS_API_KEY = 'appl_key_sub';
      await configureRevenueCat('user-1');

      const listener = jest.fn();
      const unsubscribe = subscribeCustomerInfoUpdates(listener);

      const activeInfo = makeCustomerInfo({
        active: {
          premium: makeEntitlement({
            productIdentifier: 'studywithus_pro_monthly',
            store: 'PLAY_STORE',
          }),
        },
      });

      purchasesMock.__emitCustomerInfoUpdate(activeInfo as unknown as Record<string, unknown>);
      expect(listener).toHaveBeenCalledTimes(1);
      expect(listener).toHaveBeenCalledWith(
        expect.objectContaining({
          isPremium: true,
          provider: 'GOOGLE_PLAY',
          billingPeriod: 'MONTHLY',
        }),
      );

      unsubscribe();
      expect(mockedPurchases.removeCustomerInfoUpdateListener).toHaveBeenCalledTimes(1);

      purchasesMock.__emitCustomerInfoUpdate(
        makeCustomerInfo() as unknown as Record<string, unknown>,
      );
      expect(listener).toHaveBeenCalledTimes(1);
    });
  });
});

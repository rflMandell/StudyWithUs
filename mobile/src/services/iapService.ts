import { Platform } from 'react-native';
import Purchases, {
  type CustomerInfo,
  LOG_LEVEL,
  PACKAGE_TYPE,
  PURCHASES_ERROR_CODE,
  type PurchasesIntroPrice,
  type PurchasesPackage,
} from 'react-native-purchases';
import type {
  PaywallPackageOption,
  SubscriptionBillingPeriod,
  SubscriptionProvider,
} from '@studywithus/shared/types';
import {
  calculateAnnualSavingsPercent,
  IAP_ENTITLEMENT_ID,
  IAP_FALLBACK_PRODUCTS,
  IAP_OFFERING_ID,
  inferBillingPeriodFromProductId,
} from '@studywithus/shared/utils';

export interface EntitlementSnapshot {
  isPremium: boolean;
  entitlementId: string | null;
  productId: string | null;
  billingPeriod: SubscriptionBillingPeriod | null;
  willRenew: boolean;
  isInGracePeriod: boolean;
  expiresAt: string | null;
  gracePeriodExpiresAt: string | null;
  managementUrl: string | null;
  provider: SubscriptionProvider | null;
}

export interface PurchasePackageResult {
  success: boolean;
  cancelled?: boolean;
  snapshot?: EntitlementSnapshot;
  error?: string;
}

export interface RestorePurchasesResult {
  success: boolean;
  restoredPremium: boolean;
  snapshot?: EntitlementSnapshot;
  error?: string;
}

const EMPTY_SNAPSHOT: EntitlementSnapshot = {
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

let isConfigured = false;

export function getRevenueCatApiKey(): string | null {
  if (Platform.OS === 'ios') {
    const key = process.env.EXPO_PUBLIC_REVENUECAT_IOS_API_KEY?.trim();
    return key ? key : null;
  }
  if (Platform.OS === 'android') {
    const key = process.env.EXPO_PUBLIC_REVENUECAT_ANDROID_API_KEY?.trim();
    return key ? key : null;
  }
  return null;
}

export function getRevenueCatEntitlementId(): string {
  const configured = process.env.EXPO_PUBLIC_REVENUECAT_ENTITLEMENT_ID?.trim();
  return configured ? configured : IAP_ENTITLEMENT_ID;
}

export function isRevenueCatSupported(): boolean {
  if (Platform.OS !== 'ios' && Platform.OS !== 'android') {
    return false;
  }
  return Boolean(getRevenueCatApiKey()) && typeof Purchases?.configure === 'function';
}

export function isRevenueCatConfigured(): boolean {
  return isConfigured;
}

export async function configureRevenueCat(userId?: string | null): Promise<boolean> {
  if (isConfigured) {
    return true;
  }

  if (!isRevenueCatSupported()) {
    return false;
  }

  const apiKey = getRevenueCatApiKey();
  if (!apiKey) {
    return false;
  }

  try {
    if (typeof Purchases.setLogLevel === 'function') {
      await Purchases.setLogLevel(__DEV__ ? LOG_LEVEL.DEBUG : LOG_LEVEL.WARN).catch(
        () => undefined,
      );
    }
    Purchases.configure({
      apiKey,
      appUserID: userId?.trim() || undefined,
    });
    isConfigured = true;
    return true;
  } catch {
    return false;
  }
}

export async function identifyRevenueCatUser(
  userId: string,
): Promise<EntitlementSnapshot | null> {
  const trimmedUserId = userId.trim();
  if (!trimmedUserId) {
    return null;
  }

  const configured = await configureRevenueCat(trimmedUserId);
  if (!configured) {
    return null;
  }

  try {
    const result = await Purchases.logIn(trimmedUserId);
    return extractEntitlementSnapshot(result?.customerInfo);
  } catch {
    return null;
  }
}

export async function logOutRevenueCatUser(): Promise<void> {
  if (!isConfigured) {
    return;
  }

  try {
    const anonymous =
      typeof Purchases.isAnonymous === 'function'
        ? await Purchases.isAnonymous()
        : false;
    if (!anonymous && typeof Purchases.logOut === 'function') {
      await Purchases.logOut();
    }
  } catch {
    // Logout cleanup is best-effort.
  }
}

export async function getCurrentCustomerSnapshot(): Promise<EntitlementSnapshot | null> {
  if (!isConfigured) {
    return null;
  }

  try {
    const customerInfo = await Purchases.getCustomerInfo();
    return extractEntitlementSnapshot(customerInfo);
  } catch {
    return null;
  }
}

function mapStoreToProvider(store: string | null | undefined): SubscriptionProvider {
  switch (store) {
    case 'APP_STORE':
    case 'MAC_APP_STORE':
      return 'APPLE_APP_STORE';
    case 'PLAY_STORE':
      return 'GOOGLE_PLAY';
    case 'STRIPE':
      return 'STRIPE';
    default:
      return 'REVENUECAT';
  }
}

function isFutureIsoDate(value: string | null | undefined): boolean {
  if (!value) {
    return false;
  }
  const timestamp = new Date(value).getTime();
  return !Number.isNaN(timestamp) && timestamp > Date.now();
}

export function extractEntitlementSnapshot(
  customerInfo: CustomerInfo | null | undefined,
  entitlementId?: string,
): EntitlementSnapshot {
  if (!customerInfo) {
    return { ...EMPTY_SNAPSHOT };
  }

  const targetEntitlementId = entitlementId?.trim() || getRevenueCatEntitlementId();
  const activeEntitlement = customerInfo.entitlements?.active?.[targetEntitlementId];
  const entitlement =
    activeEntitlement ?? customerInfo.entitlements?.all?.[targetEntitlementId];

  if (!entitlement) {
    return {
      ...EMPTY_SNAPSHOT,
      managementUrl: customerInfo.managementURL ?? null,
    };
  }

  const expiresAt = entitlement.expirationDate ?? null;
  const hasBillingIssue = Boolean(entitlement.billingIssueDetectedAt);
  const isInGracePeriod = hasBillingIssue && isFutureIsoDate(expiresAt);
  const isPremium = Boolean(activeEntitlement) || Boolean(entitlement.isActive) || isInGracePeriod;
  const productId = entitlement.productIdentifier || null;
  const billingPeriod = productId ? inferBillingPeriodFromProductId(productId) : null;

  return {
    isPremium,
    entitlementId: entitlement.identifier || targetEntitlementId,
    productId,
    billingPeriod,
    willRenew: Boolean(entitlement.willRenew),
    isInGracePeriod,
    expiresAt,
    gracePeriodExpiresAt: isInGracePeriod ? expiresAt : null,
    managementUrl: customerInfo.managementURL ?? null,
    provider: mapStoreToProvider(entitlement.store),
  };
}

function formatMonthlyEquivalent(amount: number, currencyCode = 'BRL'): string {
  const safeAmount = Number.isFinite(amount) && amount > 0 ? amount : 0;
  const normalizedCurrency = currencyCode.trim().toUpperCase();
  if (normalizedCurrency === 'BRL') {
    return `R$ ${safeAmount.toFixed(2).replace('.', ',')}/mês`;
  }
  try {
    const formatted = new Intl.NumberFormat('pt-BR', {
      style: 'currency',
      currency: normalizedCurrency,
    }).format(safeAmount);
    return `${formatted}/mês`;
  } catch {
    return `${normalizedCurrency} ${safeAmount.toFixed(2).replace('.', ',')}/mês`;
  }
}

export function buildFallbackPaywallPackages(): PaywallPackageOption[] {
  const monthlyFallback = IAP_FALLBACK_PRODUCTS.find(
    (product) => product.billingPeriod === 'MONTHLY',
  );

  return IAP_FALLBACK_PRODUCTS.map((product) => {
    const isAnnual = product.billingPeriod === 'ANNUAL';
    const savingsPercent =
      isAnnual && monthlyFallback
        ? calculateAnnualSavingsPercent(
            monthlyFallback.fallbackPrice,
            product.fallbackPrice,
          )
        : null;
    const monthlyEquivalentString = isAnnual
      ? formatMonthlyEquivalent(product.fallbackPrice / 12, product.fallbackCurrencyCode)
      : null;

    return {
      identifier: product.packageIdentifier,
      productId: product.productId,
      billingPeriod: product.billingPeriod,
      title: product.title,
      description: product.description,
      price: product.fallbackPrice,
      priceString: product.fallbackPriceString,
      currencyCode: product.fallbackCurrencyCode,
      monthlyEquivalentString,
      savingsPercent,
      introPriceLabel: null,
      isRecommended: Boolean(product.isRecommended),
      isFallback: true,
    };
  });
}

function resolvePackageBillingPeriod(pkg: PurchasesPackage): SubscriptionBillingPeriod {
  if (pkg.packageType === PACKAGE_TYPE.ANNUAL || pkg.identifier === '$rc_annual') {
    return 'ANNUAL';
  }
  if (pkg.packageType === PACKAGE_TYPE.MONTHLY || pkg.identifier === '$rc_monthly') {
    return 'MONTHLY';
  }
  if (pkg.packageType === PACKAGE_TYPE.LIFETIME || pkg.identifier === '$rc_lifetime') {
    return 'LIFETIME';
  }
  return inferBillingPeriodFromProductId(pkg.product.identifier);
}

function formatIntroPriceLabel(
  introPrice: PurchasesIntroPrice | null | undefined,
): string | null {
  if (!introPrice) {
    return null;
  }

  if (introPrice.price === 0) {
    const cycles = introPrice.cycles > 0 ? introPrice.cycles : 1;
    const units =
      introPrice.periodNumberOfUnits > 0
        ? introPrice.periodNumberOfUnits * cycles
        : 0;
    const unit = (introPrice.periodUnit ?? '').toUpperCase();

    if (units > 0) {
      if (unit === 'DAY') {
        return `Teste grátis de ${units} ${units === 1 ? 'dia' : 'dias'}`;
      }
      if (unit === 'WEEK') {
        const totalDays = units * 7;
        return `Teste grátis de ${totalDays} dias`;
      }
      if (unit === 'MONTH') {
        return `Teste grátis de ${units} ${units === 1 ? 'mês' : 'meses'}`;
      }
      if (unit === 'YEAR') {
        return `Teste grátis de ${units} ${units === 1 ? 'ano' : 'anos'}`;
      }
    }

    return 'Teste grátis';
  }

  return introPrice.priceString ? `Oferta inicial: ${introPrice.priceString}` : null;
}

function billingPeriodSortOrder(period: SubscriptionBillingPeriod): number {
  switch (period) {
    case 'MONTHLY':
      return 0;
    case 'ANNUAL':
      return 1;
    case 'LIFETIME':
      return 2;
    case 'UNKNOWN':
    default:
      return 3;
  }
}

export async function fetchPaywallPackages(): Promise<{
  packages: PaywallPackageOption[];
  isFallback: boolean;
}> {
  if (!isConfigured || !isRevenueCatSupported()) {
    return {
      packages: buildFallbackPaywallPackages(),
      isFallback: true,
    };
  }

  try {
    const offerings = await Purchases.getOfferings();
    const offering = offerings?.all?.[IAP_OFFERING_ID] ?? offerings?.current ?? null;
    const available = offering?.availablePackages ?? [];

    if (available.length === 0) {
      return {
        packages: buildFallbackPaywallPackages(),
        isFallback: true,
      };
    }

    const sortedPackages = [...available].sort(
      (a, b) =>
        billingPeriodSortOrder(resolvePackageBillingPeriod(a)) -
        billingPeriodSortOrder(resolvePackageBillingPeriod(b)),
    );

    const monthlyPackage =
      offering?.monthly ??
      sortedPackages.find((pkg) => resolvePackageBillingPeriod(pkg) === 'MONTHLY') ??
      null;
    const monthlyPrice = monthlyPackage?.product.price ?? null;

    const mapped: PaywallPackageOption[] = sortedPackages.map((pkg) => {
      const billingPeriod = resolvePackageBillingPeriod(pkg);
      const isAnnual = billingPeriod === 'ANNUAL';
      const price = pkg.product.price;
      const currencyCode = pkg.product.currencyCode || 'BRL';

      const savingsPercent =
        isAnnual && monthlyPrice !== null
          ? calculateAnnualSavingsPercent(monthlyPrice, price)
          : null;

      const monthlyEquivalentString = isAnnual
        ? pkg.product.pricePerMonthString
          ? `${pkg.product.pricePerMonthString}/mês`
          : formatMonthlyEquivalent(price / 12, currencyCode)
        : null;

      const fallbackTitle =
        billingPeriod === 'ANNUAL'
          ? 'Pro Anual'
          : billingPeriod === 'MONTHLY'
            ? 'Pro Mensal'
            : billingPeriod === 'LIFETIME'
              ? 'Pro Vitalício'
              : 'StudyWithUs Pro';

      return {
        identifier: pkg.identifier,
        productId: pkg.product.identifier,
        billingPeriod,
        title: pkg.product.title?.trim() || fallbackTitle,
        description:
          pkg.product.description?.trim() ||
          'Acesso completo aos recursos Pro do StudyWithUs.',
        price,
        priceString: pkg.product.priceString,
        currencyCode,
        monthlyEquivalentString,
        savingsPercent,
        introPriceLabel: formatIntroPriceLabel(pkg.product.introPrice),
        isRecommended: isAnnual,
        isFallback: false,
        rawPackage: pkg,
      };
    });

    return {
      packages: mapped,
      isFallback: false,
    };
  } catch {
    return {
      packages: buildFallbackPaywallPackages(),
      isFallback: true,
    };
  }
}

function isPurchaseCancelledError(error: unknown): boolean {
  if (!error || typeof error !== 'object') {
    return false;
  }
  const err = error as { userCancelled?: boolean | null; code?: string };
  return (
    err.userCancelled === true ||
    err.code === PURCHASES_ERROR_CODE.PURCHASE_CANCELLED_ERROR
  );
}

function translatePurchaseError(error: unknown): string {
  const code =
    error && typeof error === 'object'
      ? (error as { code?: string }).code
      : undefined;

  switch (code) {
    case PURCHASES_ERROR_CODE.NETWORK_ERROR:
    case PURCHASES_ERROR_CODE.OFFLINE_CONNECTION_ERROR:
      return 'Sem conexão com a internet. Verifique sua rede e tente novamente.';
    case PURCHASES_ERROR_CODE.PAYMENT_PENDING_ERROR:
      return 'Pagamento pendente de confirmação na loja. Assim que aprovado, seu plano será ativado.';
    case PURCHASES_ERROR_CODE.PRODUCT_ALREADY_PURCHASED_ERROR:
      return 'Esta assinatura já está ativa nesta conta da loja. Toque em restaurar compras.';
    case PURCHASES_ERROR_CODE.STORE_PROBLEM_ERROR:
      return 'Houve um problema temporário com a loja de aplicativos. Tente novamente em instantes.';
    case PURCHASES_ERROR_CODE.PURCHASE_NOT_ALLOWED_ERROR:
      return 'Compras in-app não estão permitidas neste dispositivo ou conta.';
    case PURCHASES_ERROR_CODE.PRODUCT_NOT_AVAILABLE_FOR_PURCHASE_ERROR:
      return 'Este plano não está disponível para compra no momento.';
    case PURCHASES_ERROR_CODE.OPERATION_ALREADY_IN_PROGRESS_ERROR:
      return 'Já existe uma compra em andamento. Aguarde um instante.';
    default:
      return 'Não foi possível concluir a operação na loja. Tente novamente.';
  }
}

export async function purchasePaywallPackage(
  pkg: PaywallPackageOption,
): Promise<PurchasePackageResult> {
  if (!pkg.rawPackage) {
    return {
      success: false,
      error:
        'As compras in-app estão indisponíveis neste ambiente. Configure as chaves do RevenueCat em um build nativo.',
    };
  }

  try {
    const result = await Purchases.purchasePackage(pkg.rawPackage as PurchasesPackage);
    const snapshot = extractEntitlementSnapshot(result?.customerInfo);
    return {
      success: true,
      snapshot,
    };
  } catch (error) {
    if (isPurchaseCancelledError(error)) {
      return {
        success: false,
        cancelled: true,
      };
    }
    return {
      success: false,
      error: translatePurchaseError(error),
    };
  }
}

export async function restoreIapPurchases(): Promise<RestorePurchasesResult> {
  if (!isConfigured || !isRevenueCatSupported()) {
    return {
      success: false,
      restoredPremium: false,
      error:
        'Restauração disponível apenas no app iOS/Android configurado com a loja.',
    };
  }

  try {
    const customerInfo = await Purchases.restorePurchases();
    const snapshot = extractEntitlementSnapshot(customerInfo);
    return {
      success: true,
      restoredPremium: snapshot.isPremium,
      snapshot,
    };
  } catch (error) {
    return {
      success: false,
      restoredPremium: false,
      error: translatePurchaseError(error),
    };
  }
}

export function subscribeCustomerInfoUpdates(
  listener: (snapshot: EntitlementSnapshot) => void,
): () => void {
  if (!isConfigured || typeof Purchases?.addCustomerInfoUpdateListener !== 'function') {
    return () => undefined;
  }

  const wrappedListener = (customerInfo: CustomerInfo) => {
    listener(extractEntitlementSnapshot(customerInfo));
  };

  Purchases.addCustomerInfoUpdateListener(wrappedListener);

  return () => {
    if (typeof Purchases?.removeCustomerInfoUpdateListener === 'function') {
      Purchases.removeCustomerInfoUpdateListener(wrappedListener);
    }
  };
}

export function __resetIapServiceForTests(): void {
  isConfigured = false;
}

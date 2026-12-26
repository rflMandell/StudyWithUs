package com.studywithus.subscription.domain;

import java.util.Locale;

public enum SubscriptionBillingPeriod {
    MONTHLY,
    ANNUAL,
    LIFETIME,
    UNKNOWN;

    /**
     * Infers billing period from a store product identifier.
     * Returns {@link #UNKNOWN} when {@code productId} is null, blank, or unrecognized.
     */
    public static SubscriptionBillingPeriod fromProductId(String productId) {
        if (productId == null || productId.isBlank()) {
            return UNKNOWN;
        }
        String normalized = productId.trim().toLowerCase(Locale.ROOT);
        if (normalized.contains("lifetime") || normalized.contains("vitalicio")) {
            return LIFETIME;
        }
        if (normalized.contains("annual") || normalized.contains("yearly") || normalized.contains("year")
                || normalized.contains("anual")) {
            return ANNUAL;
        }
        if (normalized.contains("monthly") || normalized.contains("month") || normalized.contains("mensal")) {
            return MONTHLY;
        }
        return UNKNOWN;
    }
}

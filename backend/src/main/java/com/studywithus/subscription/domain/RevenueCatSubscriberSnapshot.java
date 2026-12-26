package com.studywithus.subscription.domain;

import java.time.Instant;

public record RevenueCatSubscriberSnapshot(
        boolean hasActiveEntitlement,
        String entitlementId,
        String productId,
        SubscriptionProvider provider,
        String externalId,
        Instant expiresAt,
        Instant gracePeriodExpiresAt,
        boolean willRenew,
        SubscriptionEnvironment environment,
        String managementUrl,
        boolean billingIssue
) {
}

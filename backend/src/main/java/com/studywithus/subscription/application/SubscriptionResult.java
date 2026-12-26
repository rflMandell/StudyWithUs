package com.studywithus.subscription.application;

import com.studywithus.subscription.domain.Subscription;
import com.studywithus.subscription.domain.SubscriptionBillingPeriod;
import com.studywithus.subscription.domain.SubscriptionEnvironment;
import com.studywithus.subscription.domain.SubscriptionPlan;
import com.studywithus.subscription.domain.SubscriptionProvider;
import com.studywithus.subscription.domain.SubscriptionStatus;

import java.time.Instant;
import java.util.UUID;

public record SubscriptionResult(
        UUID id,
        UUID userId,
        SubscriptionProvider provider,
        String externalId,
        SubscriptionPlan plan,
        SubscriptionStatus status,
        boolean active,
        boolean premium,
        String productId,
        String entitlementId,
        SubscriptionBillingPeriod billingPeriod,
        boolean willRenew,
        boolean inGracePeriod,
        Instant gracePeriodExpiresAt,
        SubscriptionEnvironment environment,
        String managementUrl,
        boolean managedExternally,
        Instant startedAt,
        Instant expiresAt,
        Instant createdAt,
        Instant updatedAt
) {
    public static SubscriptionResult fromDomain(Subscription domain) {
        return new SubscriptionResult(
                domain.getId(),
                domain.getUserId(),
                domain.getProvider(),
                domain.getExternalId(),
                domain.getPlan(),
                domain.getStatus(),
                domain.isActive(),
                domain.isPremiumActive(),
                domain.getProductId(),
                domain.getEntitlementId(),
                domain.getBillingPeriod(),
                domain.isWillRenew(),
                domain.isInGracePeriod(),
                domain.getGracePeriodExpiresAt(),
                domain.getEnvironment(),
                domain.getManagementUrl(),
                domain.isManagedExternally(),
                domain.getStartedAt(),
                domain.getExpiresAt(),
                domain.getCreatedAt(),
                domain.getUpdatedAt()
        );
    }

    public static SubscriptionResult free(UUID userId) {
        return new SubscriptionResult(
                null,
                userId,
                SubscriptionProvider.MOCK,
                null,
                SubscriptionPlan.FREE,
                SubscriptionStatus.ACTIVE,
                true,
                false,
                null,
                null,
                null,
                false,
                false,
                null,
                null,
                null,
                false,
                Instant.EPOCH,
                null,
                Instant.EPOCH,
                Instant.EPOCH
        );
    }
}

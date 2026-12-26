package com.studywithus.subscription.domain;

import com.studywithus.shared.domain.DomainException;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import org.springframework.http.HttpStatus;

import java.time.Instant;
import java.util.UUID;

@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class Subscription {

    private UUID id;
    private UUID userId;
    private SubscriptionProvider provider;
    private String externalId;
    private SubscriptionPlan plan;
    private SubscriptionStatus status;
    private Instant startedAt;
    private Instant expiresAt;
    private String productId;
    private String entitlementId;
    private SubscriptionBillingPeriod billingPeriod;
    @Builder.Default
    private boolean willRenew = true;
    private Instant gracePeriodExpiresAt;
    private SubscriptionEnvironment environment;
    private Instant lastEventAt;
    private String managementUrl;
    private Instant createdAt;
    private Instant updatedAt;

    public static Subscription createPending(
            UUID userId,
            SubscriptionProvider provider,
            String externalId,
            SubscriptionPlan plan
    ) {
        if (userId == null) {
            throw new DomainException(HttpStatus.BAD_REQUEST, "INVALID_USER_ID", "User ID is required");
        }
        if (provider == null) {
            provider = SubscriptionProvider.MOCK;
        }
        if (plan == null) {
            plan = SubscriptionPlan.PREMIUM;
        }

        Instant now = Instant.now();
        return Subscription.builder()
                .id(UUID.randomUUID())
                .userId(userId)
                .provider(provider)
                .externalId(externalId != null ? externalId : "sub_" + UUID.randomUUID())
                .plan(plan)
                .status(SubscriptionStatus.PENDING)
                .startedAt(now)
                .expiresAt(null)
                .willRenew(true)
                .createdAt(now)
                .updatedAt(now)
                .build();
    }

    public void activate(Instant expiresAt) {
        Instant now = Instant.now();
        this.status = SubscriptionStatus.ACTIVE;
        this.startedAt = now;
        this.expiresAt = expiresAt;
        this.willRenew = true;
        this.gracePeriodExpiresAt = null;
        this.updatedAt = now;
    }

    public void cancel() {
        this.status = SubscriptionStatus.CANCELED;
        this.willRenew = false;
        this.gracePeriodExpiresAt = null;
        this.updatedAt = Instant.now();
    }

    public void expire() {
        this.status = SubscriptionStatus.EXPIRED;
        this.willRenew = false;
        this.gracePeriodExpiresAt = null;
        this.updatedAt = Instant.now();
    }

    public void renew(Instant newExpiresAt) {
        this.status = SubscriptionStatus.ACTIVE;
        this.expiresAt = newExpiresAt;
        this.willRenew = true;
        this.gracePeriodExpiresAt = null;
        this.updatedAt = Instant.now();
    }

    public void markAutoRenewDisabled(Instant expiresAt) {
        this.status = SubscriptionStatus.ACTIVE;
        this.willRenew = false;
        if (expiresAt != null) {
            this.expiresAt = expiresAt;
        }
        this.updatedAt = Instant.now();
    }

    public void markPastDue() {
        markPastDue(null);
    }

    public void markPastDue(Instant gracePeriodExpiresAt) {
        this.status = SubscriptionStatus.PAST_DUE;
        this.gracePeriodExpiresAt = gracePeriodExpiresAt;
        this.updatedAt = Instant.now();
    }

    public void updateProviderDetails(SubscriptionProvider provider, String externalId, SubscriptionPlan plan) {
        if (provider != null) {
            this.provider = provider;
        }
        if (externalId != null && !externalId.isBlank()) {
            this.externalId = externalId.trim();
        }
        if (plan != null) {
            this.plan = plan;
        }
        this.updatedAt = Instant.now();
    }

    public void updateIapMetadata(
            String productId,
            String entitlementId,
            SubscriptionBillingPeriod billingPeriod,
            SubscriptionEnvironment environment,
            String managementUrl,
            Instant eventTimestamp
    ) {
        if (productId != null && !productId.isBlank()) {
            this.productId = productId.trim();
        }
        if (entitlementId != null && !entitlementId.isBlank()) {
            this.entitlementId = entitlementId.trim();
        }
        if (billingPeriod != null) {
            this.billingPeriod = billingPeriod;
        }
        if (environment != null) {
            this.environment = environment;
        }
        if (managementUrl != null && !managementUrl.isBlank()) {
            this.managementUrl = managementUrl.trim();
        }
        if (eventTimestamp != null && (this.lastEventAt == null || !eventTimestamp.isBefore(this.lastEventAt))) {
            this.lastEventAt = eventTimestamp;
        }
        this.updatedAt = Instant.now();
    }

    public boolean isActive() {
        Instant now = Instant.now();
        if (this.status == SubscriptionStatus.ACTIVE) {
            return this.expiresAt == null || this.expiresAt.isAfter(now);
        }
        return this.status == SubscriptionStatus.PAST_DUE
                && this.gracePeriodExpiresAt != null
                && this.gracePeriodExpiresAt.isAfter(now);
    }

    public boolean isInGracePeriod() {
        return this.status == SubscriptionStatus.PAST_DUE
                && this.gracePeriodExpiresAt != null
                && this.gracePeriodExpiresAt.isAfter(Instant.now());
    }

    public boolean isPremiumActive() {
        return isActive() && this.plan == SubscriptionPlan.PREMIUM;
    }

    public boolean isManagedExternally() {
        return this.provider == SubscriptionProvider.APPLE_APP_STORE
                || this.provider == SubscriptionProvider.GOOGLE_PLAY
                || this.provider == SubscriptionProvider.REVENUECAT;
    }
}

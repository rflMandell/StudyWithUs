package com.studywithus.subscription.infrastructure;

import com.studywithus.subscription.domain.Subscription;
import com.studywithus.subscription.domain.SubscriptionBillingPeriod;
import com.studywithus.subscription.domain.SubscriptionEnvironment;
import com.studywithus.subscription.domain.SubscriptionPlan;
import com.studywithus.subscription.domain.SubscriptionProvider;
import com.studywithus.subscription.domain.SubscriptionStatus;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "subscriptions")
@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class SubscriptionJpaEntity {

    @Id
    private UUID id;

    @Column(name = "user_id", nullable = false, unique = true)
    private UUID userId;

    @Column(nullable = false, length = 50)
    private String provider;

    @Column(name = "external_id", nullable = false)
    private String externalId;

    @Column(nullable = false, length = 50)
    private String plan;

    @Column(nullable = false, length = 30)
    private String status;

    @Column(name = "started_at", nullable = false)
    private Instant startedAt;

    @Column(name = "expires_at")
    private Instant expiresAt;

    @Column(name = "product_id", length = 150)
    private String productId;

    @Column(name = "entitlement_id", length = 100)
    private String entitlementId;

    @Column(name = "billing_period", length = 30)
    private String billingPeriod;

    @Column(name = "will_renew", nullable = false)
    private Boolean willRenew;

    @Column(name = "grace_period_expires_at")
    private Instant gracePeriodExpiresAt;

    @Column(length = 30)
    private String environment;

    @Column(name = "last_event_at")
    private Instant lastEventAt;

    @Column(name = "management_url", columnDefinition = "TEXT")
    private String managementUrl;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    public Subscription toDomain() {
        return Subscription.builder()
                .id(this.id)
                .userId(this.userId)
                .provider(SubscriptionProvider.valueOf(this.provider))
                .externalId(this.externalId)
                .plan(SubscriptionPlan.valueOf(this.plan))
                .status(SubscriptionStatus.valueOf(this.status))
                .startedAt(this.startedAt)
                .expiresAt(this.expiresAt)
                .productId(this.productId)
                .entitlementId(this.entitlementId)
                .billingPeriod(parseBillingPeriod(this.billingPeriod))
                .willRenew(this.willRenew == null || this.willRenew)
                .gracePeriodExpiresAt(this.gracePeriodExpiresAt)
                .environment(SubscriptionEnvironment.fromString(this.environment))
                .lastEventAt(this.lastEventAt)
                .managementUrl(this.managementUrl)
                .createdAt(this.createdAt)
                .updatedAt(this.updatedAt)
                .build();
    }

    public static SubscriptionJpaEntity fromDomain(Subscription domain) {
        return SubscriptionJpaEntity.builder()
                .id(domain.getId())
                .userId(domain.getUserId())
                .provider(domain.getProvider().name())
                .externalId(domain.getExternalId())
                .plan(domain.getPlan().name())
                .status(domain.getStatus().name())
                .startedAt(domain.getStartedAt())
                .expiresAt(domain.getExpiresAt())
                .productId(domain.getProductId())
                .entitlementId(domain.getEntitlementId())
                .billingPeriod(domain.getBillingPeriod() != null ? domain.getBillingPeriod().name() : null)
                .willRenew(domain.isWillRenew())
                .gracePeriodExpiresAt(domain.getGracePeriodExpiresAt())
                .environment(domain.getEnvironment() != null ? domain.getEnvironment().name() : null)
                .lastEventAt(domain.getLastEventAt())
                .managementUrl(domain.getManagementUrl())
                .createdAt(domain.getCreatedAt())
                .updatedAt(domain.getUpdatedAt())
                .build();
    }

    private static SubscriptionBillingPeriod parseBillingPeriod(String value) {
        if (value == null || value.isBlank()) {
            return null;
        }
        try {
            return SubscriptionBillingPeriod.valueOf(value.trim());
        } catch (IllegalArgumentException ignored) {
            return SubscriptionBillingPeriod.UNKNOWN;
        }
    }
}

package com.studywithus.subscription.application;

import com.studywithus.subscription.domain.RevenueCatApiPort;
import com.studywithus.subscription.domain.RevenueCatSubscriberSnapshot;
import com.studywithus.subscription.domain.Subscription;
import com.studywithus.subscription.domain.SubscriptionActivatedEvent;
import com.studywithus.subscription.domain.SubscriptionBillingPeriod;
import com.studywithus.subscription.domain.SubscriptionPlan;
import com.studywithus.subscription.domain.SubscriptionProvider;
import com.studywithus.subscription.domain.SubscriptionRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.Optional;
import java.util.UUID;

@Slf4j
@Service
@RequiredArgsConstructor
public class SyncRevenueCatSubscriptionUseCase {

    private final RevenueCatApiPort revenueCatApiPort;
    private final SubscriptionRepository subscriptionRepository;
    private final GetSubscriptionUseCase getSubscriptionUseCase;
    private final ApplicationEventPublisher eventPublisher;

    @Transactional
    public SubscriptionResult execute(UUID userId) {
        if (!revenueCatApiPort.isConfigured()) {
            log.debug("RevenueCat API not configured; falling back to local subscription state for userId={}", userId);
            return getSubscriptionUseCase.execute(userId);
        }

        Optional<RevenueCatSubscriberSnapshot> snapshotOpt = revenueCatApiPort.fetchSubscriber(userId);
        Optional<Subscription> existingOpt = subscriptionRepository.findByUserId(userId);

        if (snapshotOpt.isEmpty() || !snapshotOpt.get().hasActiveEntitlement()) {
            if (existingOpt.isPresent()) {
                Subscription existing = existingOpt.get();
                if (existing.isManagedExternally() && existing.isActive()) {
                    existing.expire();
                    Subscription saved = subscriptionRepository.save(existing);
                    log.info("Expired local external subscription after RevenueCat sync: id={}, userId={}",
                            saved.getId(), userId);
                    return SubscriptionResult.fromDomain(saved);
                }
                return SubscriptionResult.fromDomain(existing);
            }
            return SubscriptionResult.free(userId);
        }

        RevenueCatSubscriberSnapshot snapshot = snapshotOpt.get();
        Instant now = Instant.now();
        boolean inGracePeriod = snapshot.billingIssue()
                && snapshot.gracePeriodExpiresAt() != null
                && snapshot.gracePeriodExpiresAt().isAfter(now);

        SubscriptionProvider provider = snapshot.provider() != null
                ? snapshot.provider()
                : SubscriptionProvider.REVENUECAT;
        String externalId = (snapshot.externalId() != null && !snapshot.externalId().isBlank())
                ? snapshot.externalId()
                : "rc_sync_" + userId;

        boolean wasActive = existingOpt.map(Subscription::isActive).orElse(false);
        Subscription subscription = existingOpt.orElseGet(() -> Subscription.createPending(
                userId,
                provider,
                externalId,
                SubscriptionPlan.PREMIUM
        ));

        subscription.updateProviderDetails(provider, externalId, SubscriptionPlan.PREMIUM);
        subscription.updateIapMetadata(
                snapshot.productId(),
                snapshot.entitlementId(),
                SubscriptionBillingPeriod.fromProductId(snapshot.productId()),
                snapshot.environment(),
                snapshot.managementUrl(),
                null
        );

        if (inGracePeriod) {
            subscription.setExpiresAt(snapshot.expiresAt());
            subscription.markPastDue(snapshot.gracePeriodExpiresAt());
            subscription.setWillRenew(snapshot.willRenew());
        } else if (snapshot.willRenew()) {
            subscription.activate(snapshot.expiresAt());
        } else {
            subscription.setGracePeriodExpiresAt(null);
            subscription.markAutoRenewDisabled(snapshot.expiresAt());
        }

        Subscription saved = subscriptionRepository.save(subscription);

        if (!wasActive && saved.isActive()) {
            eventPublisher.publishEvent(new SubscriptionActivatedEvent(
                    saved.getId(),
                    saved.getUserId(),
                    saved.getPlan(),
                    saved.getExpiresAt()
            ));
        }

        log.info("Synced RevenueCat subscription for userId={}: status={}, provider={}, willRenew={}",
                userId, saved.getStatus(), saved.getProvider(), saved.isWillRenew());
        return SubscriptionResult.fromDomain(saved);
    }
}

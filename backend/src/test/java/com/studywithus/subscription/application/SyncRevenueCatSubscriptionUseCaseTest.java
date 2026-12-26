package com.studywithus.subscription.application;

import com.studywithus.subscription.domain.RevenueCatApiPort;
import com.studywithus.subscription.domain.RevenueCatSubscriberSnapshot;
import com.studywithus.subscription.domain.Subscription;
import com.studywithus.subscription.domain.SubscriptionActivatedEvent;
import com.studywithus.subscription.domain.SubscriptionBillingPeriod;
import com.studywithus.subscription.domain.SubscriptionEnvironment;
import com.studywithus.subscription.domain.SubscriptionPlan;
import com.studywithus.subscription.domain.SubscriptionProvider;
import com.studywithus.subscription.domain.SubscriptionRepository;
import com.studywithus.subscription.domain.SubscriptionStatus;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.context.ApplicationEventPublisher;

import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class SyncRevenueCatSubscriptionUseCaseTest {

    @Mock
    private RevenueCatApiPort revenueCatApiPort;

    @Mock
    private SubscriptionRepository subscriptionRepository;

    @Mock
    private GetSubscriptionUseCase getSubscriptionUseCase;

    @Mock
    private ApplicationEventPublisher eventPublisher;

    @InjectMocks
    private SyncRevenueCatSubscriptionUseCase useCase;

    private UUID userId;

    @BeforeEach
    void setUp() {
        userId = UUID.randomUUID();
    }

    @Test
    @DisplayName("Should fallback to local state when RevenueCat API is not configured")
    void shouldFallbackWhenUnconfigured() {
        SubscriptionResult localFree = SubscriptionResult.free(userId);
        when(revenueCatApiPort.isConfigured()).thenReturn(false);
        when(getSubscriptionUseCase.execute(userId)).thenReturn(localFree);

        SubscriptionResult result = useCase.execute(userId);

        assertThat(result.plan()).isEqualTo(SubscriptionPlan.FREE);
        verify(revenueCatApiPort, never()).fetchSubscriber(any());
    }

    @Test
    @DisplayName("Should activate local subscription from active RevenueCat snapshot")
    void shouldActivateFromActiveSnapshot() {
        Instant expiresAt = Instant.now().plus(30, ChronoUnit.DAYS);
        RevenueCatSubscriberSnapshot snapshot = new RevenueCatSubscriberSnapshot(
                true,
                "premium",
                "studywithus_pro_annual",
                SubscriptionProvider.APPLE_APP_STORE,
                "orig_tx_123",
                expiresAt,
                null,
                true,
                SubscriptionEnvironment.PRODUCTION,
                "https://apps.apple.com/account/subscriptions",
                false
        );

        when(revenueCatApiPort.isConfigured()).thenReturn(true);
        when(revenueCatApiPort.fetchSubscriber(userId)).thenReturn(Optional.of(snapshot));
        when(subscriptionRepository.findByUserId(userId)).thenReturn(Optional.empty());
        when(subscriptionRepository.save(any(Subscription.class))).thenAnswer(inv -> inv.getArgument(0));

        SubscriptionResult result = useCase.execute(userId);

        assertThat(result.premium()).isTrue();
        assertThat(result.active()).isTrue();
        assertThat(result.provider()).isEqualTo(SubscriptionProvider.APPLE_APP_STORE);
        assertThat(result.productId()).isEqualTo("studywithus_pro_annual");
        assertThat(result.billingPeriod()).isEqualTo(SubscriptionBillingPeriod.ANNUAL);
        assertThat(result.willRenew()).isTrue();
        assertThat(result.managedExternally()).isTrue();
        verify(eventPublisher).publishEvent(any(SubscriptionActivatedEvent.class));
    }

    @Test
    @DisplayName("Should preserve PAST_DUE grace period access from snapshot")
    void shouldSyncGracePeriodSnapshot() {
        Instant graceExpiresAt = Instant.now().plus(5, ChronoUnit.DAYS);
        RevenueCatSubscriberSnapshot snapshot = new RevenueCatSubscriberSnapshot(
                true,
                "premium",
                "studywithus_pro_monthly",
                SubscriptionProvider.GOOGLE_PLAY,
                "gpa_123",
                Instant.now().minus(1, ChronoUnit.HOURS),
                graceExpiresAt,
                true,
                SubscriptionEnvironment.PRODUCTION,
                "https://play.google.com/store/account/subscriptions",
                true
        );

        when(revenueCatApiPort.isConfigured()).thenReturn(true);
        when(revenueCatApiPort.fetchSubscriber(userId)).thenReturn(Optional.of(snapshot));
        when(subscriptionRepository.findByUserId(userId)).thenReturn(Optional.empty());
        when(subscriptionRepository.save(any(Subscription.class))).thenAnswer(inv -> inv.getArgument(0));

        SubscriptionResult result = useCase.execute(userId);

        assertThat(result.status()).isEqualTo(SubscriptionStatus.PAST_DUE);
        assertThat(result.inGracePeriod()).isTrue();
        assertThat(result.active()).isTrue();
        assertThat(result.premium()).isTrue();
    }

    @Test
    @DisplayName("Should expire local externally-managed subscription when RevenueCat has no active entitlement")
    void shouldExpireExternalSubWhenInactiveInRevenueCat() {
        Subscription external = Subscription.createPending(
                userId,
                SubscriptionProvider.APPLE_APP_STORE,
                "orig_old",
                SubscriptionPlan.PREMIUM
        );
        external.activate(Instant.now().plus(5, ChronoUnit.DAYS));

        when(revenueCatApiPort.isConfigured()).thenReturn(true);
        when(revenueCatApiPort.fetchSubscriber(userId)).thenReturn(Optional.empty());
        when(subscriptionRepository.findByUserId(userId)).thenReturn(Optional.of(external));
        when(subscriptionRepository.save(any(Subscription.class))).thenAnswer(inv -> inv.getArgument(0));

        SubscriptionResult result = useCase.execute(userId);

        assertThat(result.status()).isEqualTo(SubscriptionStatus.EXPIRED);
        assertThat(result.active()).isFalse();
        verify(subscriptionRepository).save(external);
    }

    @Test
    @DisplayName("Should NOT overwrite active STRIPE subscription when RevenueCat has no active entitlement")
    void shouldPreserveActiveStripeSubscription() {
        Subscription stripe = Subscription.createPending(
                userId,
                SubscriptionProvider.STRIPE,
                "cs_stripe_1",
                SubscriptionPlan.PREMIUM
        );
        stripe.activate(Instant.now().plus(20, ChronoUnit.DAYS));

        when(revenueCatApiPort.isConfigured()).thenReturn(true);
        when(revenueCatApiPort.fetchSubscriber(userId)).thenReturn(Optional.empty());
        when(subscriptionRepository.findByUserId(userId)).thenReturn(Optional.of(stripe));

        SubscriptionResult result = useCase.execute(userId);

        assertThat(result.status()).isEqualTo(SubscriptionStatus.ACTIVE);
        assertThat(result.provider()).isEqualTo(SubscriptionProvider.STRIPE);
        assertThat(result.active()).isTrue();
        verify(subscriptionRepository, never()).save(any());
    }
}

package com.studywithus.subscription.application;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.studywithus.identity.domain.User;
import com.studywithus.identity.domain.UserRepository;
import com.studywithus.shared.domain.DomainException;
import com.studywithus.subscription.domain.MobileWebhookVerifierPort;
import com.studywithus.subscription.domain.Subscription;
import com.studywithus.subscription.domain.SubscriptionActivatedEvent;
import com.studywithus.subscription.domain.SubscriptionBillingPeriod;
import com.studywithus.subscription.domain.SubscriptionCanceledEvent;
import com.studywithus.subscription.domain.SubscriptionEnvironment;
import com.studywithus.subscription.domain.SubscriptionEvent;
import com.studywithus.subscription.domain.SubscriptionEventRepository;
import com.studywithus.subscription.domain.SubscriptionPlan;
import com.studywithus.subscription.domain.SubscriptionProvider;
import com.studywithus.subscription.domain.SubscriptionRepository;
import com.studywithus.subscription.domain.SubscriptionStatus;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.Spy;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.http.HttpStatus;
import org.springframework.test.util.ReflectionTestUtils;

import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class ProcessRevenueCatWebhookUseCaseTest {

    @Mock
    private MobileWebhookVerifierPort mobileWebhookVerifierPort;

    @Mock
    private SubscriptionRepository subscriptionRepository;

    @Mock
    private SubscriptionEventRepository subscriptionEventRepository;

    @Mock
    private SubscriptionEventRecorder subscriptionEventRecorder;

    @Mock
    private UserRepository userRepository;

    @Spy
    private ObjectMapper objectMapper = new ObjectMapper();

    @Mock
    private ApplicationEventPublisher eventPublisher;

    @InjectMocks
    private ProcessRevenueCatWebhookUseCase useCase;

    private UUID userId;
    private User user;

    @BeforeEach
    void setUp() {
        userId = UUID.randomUUID();
        user = User.builder().id(userId).build();
        ReflectionTestUtils.setField(useCase, "configuredEntitlementId", "premium");
        ReflectionTestUtils.setField(useCase, "allowSandbox", true);
        lenient().when(subscriptionEventRecorder.recordIfAbsent(any(), any(), any(), any())).thenReturn(true);
    }

    @Test
    @DisplayName("Should create and activate unified subscription on APP_STORE INITIAL_PURCHASE")
    void shouldCreateAndActivateOnAppStoreInitialPurchase() {
        long expiresAtMs = Instant.now().plus(30, ChronoUnit.DAYS).toEpochMilli();
        String payload = """
                {
                  "event": {
                    "id": "evt_ios_1",
                    "type": "INITIAL_PURCHASE",
                    "app_user_id": "%s",
                    "store": "APP_STORE",
                    "product_id": "studywithus_pro_monthly",
                    "entitlement_ids": ["premium"],
                    "environment": "PRODUCTION",
                    "management_url": "https://apps.apple.com/account/subscriptions",
                    "original_transaction_id": "orig_ios_tx_1",
                    "transaction_id": "ios_tx_1",
                    "expiration_at_ms": %d
                  }
                }
                """.formatted(userId, expiresAtMs);

        when(mobileWebhookVerifierPort.verifyAuthorizationHeader("Bearer valid")).thenReturn(true);
        when(subscriptionEventRepository.existsByProviderEventId("rc:evt_ios_1")).thenReturn(false);
        when(userRepository.findById(userId)).thenReturn(Optional.of(user));
        when(subscriptionRepository.findByUserId(userId)).thenReturn(Optional.empty());
        when(subscriptionRepository.save(any(Subscription.class))).thenAnswer(inv -> inv.getArgument(0));
        SubscriptionEvent recorded = SubscriptionEvent.create(null, "rc:evt_ios_1", "INITIAL_PURCHASE", payload);
        when(subscriptionEventRepository.findByProviderEventId("rc:evt_ios_1")).thenReturn(Optional.of(recorded));

        useCase.execute(new ProcessRevenueCatWebhookCommand("Bearer valid", payload));

        ArgumentCaptor<Subscription> subCaptor = ArgumentCaptor.forClass(Subscription.class);
        verify(subscriptionRepository, times(1)).save(subCaptor.capture());
        Subscription activated = subCaptor.getValue();

        assertThat(activated.getUserId()).isEqualTo(userId);
        assertThat(activated.getProvider()).isEqualTo(SubscriptionProvider.APPLE_APP_STORE);
        assertThat(activated.getExternalId()).isEqualTo("orig_ios_tx_1");
        assertThat(activated.getPlan()).isEqualTo(SubscriptionPlan.PREMIUM);
        assertThat(activated.getStatus()).isEqualTo(SubscriptionStatus.ACTIVE);
        assertThat(activated.getProductId()).isEqualTo("studywithus_pro_monthly");
        assertThat(activated.getEntitlementId()).isEqualTo("premium");
        assertThat(activated.getBillingPeriod()).isEqualTo(SubscriptionBillingPeriod.MONTHLY);
        assertThat(activated.getEnvironment()).isEqualTo(SubscriptionEnvironment.PRODUCTION);
        assertThat(activated.getManagementUrl()).isEqualTo("https://apps.apple.com/account/subscriptions");
        assertThat(activated.isWillRenew()).isTrue();
        assertThat(activated.getExpiresAt()).isEqualTo(Instant.ofEpochMilli(expiresAtMs));
        assertThat(activated.isActive()).isTrue();

        assertThat(recorded.getSubscriptionId()).isEqualTo(activated.getId());
        verify(subscriptionEventRepository).save(recorded);
        verify(eventPublisher).publishEvent(any(SubscriptionActivatedEvent.class));
    }

    @Test
    @DisplayName("Should update existing subscription on PLAY_STORE INITIAL_PURCHASE using alias fallback")
    void shouldUpdateExistingSubscriptionOnPlayStoreInitialPurchase() {
        long expiresAtMs = Instant.now().plus(30, ChronoUnit.DAYS).toEpochMilli();
        String payload = """
                {
                  "event": {
                    "id": "evt_android_1",
                    "type": "INITIAL_PURCHASE",
                    "app_user_id": "$RCAnonymousID:anon123",
                    "aliases": ["not-a-uuid", "%s"],
                    "store": "PLAY_STORE",
                    "transaction_id": "gpa_tx_1",
                    "expiration_at_ms": %d
                  }
                }
                """.formatted(userId, expiresAtMs);

        Subscription existing = Subscription.createPending(
                userId,
                SubscriptionProvider.STRIPE,
                "cs_old",
                SubscriptionPlan.FREE
        );

        when(mobileWebhookVerifierPort.verifyAuthorizationHeader("Bearer valid")).thenReturn(true);
        when(subscriptionEventRepository.existsByProviderEventId("rc:evt_android_1")).thenReturn(false);
        when(userRepository.findById(userId)).thenReturn(Optional.of(user));
        when(subscriptionRepository.findByUserId(userId)).thenReturn(Optional.of(existing));

        useCase.execute(new ProcessRevenueCatWebhookCommand("Bearer valid", payload));

        assertThat(existing.getProvider()).isEqualTo(SubscriptionProvider.GOOGLE_PLAY);
        assertThat(existing.getExternalId()).isEqualTo("gpa_tx_1");
        assertThat(existing.getPlan()).isEqualTo(SubscriptionPlan.PREMIUM);
        assertThat(existing.getStatus()).isEqualTo(SubscriptionStatus.ACTIVE);
        assertThat(existing.getExpiresAt()).isEqualTo(Instant.ofEpochMilli(expiresAtMs));

        verify(subscriptionRepository, times(1)).save(existing);
        verify(eventPublisher).publishEvent(any(SubscriptionActivatedEvent.class));
    }

    @Test
    @DisplayName("Should handle PRODUCT_CHANGE from monthly to annual using new_product_id")
    void shouldHandleProductChangeToAnnual() {
        long newExpiresAtMs = Instant.now().plus(365, ChronoUnit.DAYS).toEpochMilli();
        String payload = """
                {
                  "event": {
                    "id": "evt_prod_change_1",
                    "type": "PRODUCT_CHANGE",
                    "app_user_id": "%s",
                    "store": "APP_STORE",
                    "product_id": "studywithus_pro_monthly",
                    "new_product_id": "studywithus_pro_annual",
                    "entitlement_ids": ["premium"],
                    "original_transaction_id": "orig_ios_tx_1",
                    "expiration_at_ms": %d
                  }
                }
                """.formatted(userId, newExpiresAtMs);

        Subscription existing = Subscription.createPending(
                userId,
                SubscriptionProvider.APPLE_APP_STORE,
                "orig_ios_tx_1",
                SubscriptionPlan.PREMIUM
        );
        existing.setProductId("studywithus_pro_monthly");
        existing.setBillingPeriod(SubscriptionBillingPeriod.MONTHLY);
        existing.activate(Instant.now().plus(20, ChronoUnit.DAYS));

        when(mobileWebhookVerifierPort.verifyAuthorizationHeader("Bearer valid")).thenReturn(true);
        when(subscriptionEventRepository.existsByProviderEventId("rc:evt_prod_change_1")).thenReturn(false);
        when(userRepository.findById(userId)).thenReturn(Optional.of(user));
        when(subscriptionRepository.findByUserId(userId)).thenReturn(Optional.of(existing));

        useCase.execute(new ProcessRevenueCatWebhookCommand("Bearer valid", payload));

        assertThat(existing.getProductId()).isEqualTo("studywithus_pro_annual");
        assertThat(existing.getBillingPeriod()).isEqualTo(SubscriptionBillingPeriod.ANNUAL);
        assertThat(existing.getStatus()).isEqualTo(SubscriptionStatus.ACTIVE);
        assertThat(existing.getExpiresAt()).isEqualTo(Instant.ofEpochMilli(newExpiresAtMs));
        verify(subscriptionRepository).save(existing);
        verify(eventPublisher).publishEvent(any(SubscriptionActivatedEvent.class));
    }

    @Test
    @DisplayName("Should renew active subscription on RENEWAL and SUBSCRIPTION_EXTENDED")
    void shouldRenewAndExtendSubscription() {
        long renewedMs = Instant.now().plus(60, ChronoUnit.DAYS).toEpochMilli();
        String renewalPayload = """
                {
                  "event": {
                    "id": "evt_renew_1",
                    "type": "RENEWAL",
                    "app_user_id": "%s",
                    "store": "APP_STORE",
                    "original_transaction_id": "orig_ios_tx_1",
                    "expiration_at_ms": %d
                  }
                }
                """.formatted(userId, renewedMs);

        long extendedMs = Instant.now().plus(90, ChronoUnit.DAYS).toEpochMilli();
        String extendedPayload = """
                {
                  "event": {
                    "id": "evt_extend_1",
                    "type": "SUBSCRIPTION_EXTENDED",
                    "app_user_id": "%s",
                    "store": "APP_STORE",
                    "original_transaction_id": "orig_ios_tx_1",
                    "expiration_at_ms": %d
                  }
                }
                """.formatted(userId, extendedMs);

        Subscription existing = Subscription.createPending(
                userId,
                SubscriptionProvider.APPLE_APP_STORE,
                "orig_ios_tx_1",
                SubscriptionPlan.PREMIUM
        );
        existing.activate(Instant.now().plus(5, ChronoUnit.DAYS));

        when(mobileWebhookVerifierPort.verifyAuthorizationHeader("Bearer valid")).thenReturn(true);
        when(subscriptionEventRepository.existsByProviderEventId(any())).thenReturn(false);
        when(userRepository.findById(userId)).thenReturn(Optional.of(user));
        when(subscriptionRepository.findByUserId(userId)).thenReturn(Optional.of(existing));

        useCase.execute(new ProcessRevenueCatWebhookCommand("Bearer valid", renewalPayload));
        assertThat(existing.getExpiresAt()).isEqualTo(Instant.ofEpochMilli(renewedMs));

        useCase.execute(new ProcessRevenueCatWebhookCommand("Bearer valid", extendedPayload));
        assertThat(existing.getStatus()).isEqualTo(SubscriptionStatus.ACTIVE);
        assertThat(existing.getExpiresAt()).isEqualTo(Instant.ofEpochMilli(extendedMs));
        verify(eventPublisher, times(2)).publishEvent(any(SubscriptionActivatedEvent.class));
    }

    @Test
    @DisplayName("Should activate subscription on TEMPORARY_ENTITLEMENT_GRANT and REFUND_REVERSED")
    void shouldHandleTemporaryGrantAndRefundReversed() {
        long expiresAtMs = Instant.now().plus(7, ChronoUnit.DAYS).toEpochMilli();
        String grantPayload = """
                {
                  "event": {
                    "id": "evt_grant_1",
                    "type": "TEMPORARY_ENTITLEMENT_GRANT",
                    "app_user_id": "%s",
                    "store": "APP_STORE",
                    "original_transaction_id": "orig_ios_tx_1",
                    "expiration_at_ms": %d
                  }
                }
                """.formatted(userId, expiresAtMs);

        String refundRevPayload = """
                {
                  "event": {
                    "id": "evt_refund_rev_1",
                    "type": "REFUND_REVERSED",
                    "app_user_id": "%s",
                    "store": "APP_STORE",
                    "original_transaction_id": "orig_ios_tx_1",
                    "expiration_at_ms": %d
                  }
                }
                """.formatted(userId, expiresAtMs);

        Subscription existing = Subscription.createPending(
                userId,
                SubscriptionProvider.APPLE_APP_STORE,
                "orig_ios_tx_1",
                SubscriptionPlan.PREMIUM
        );
        existing.cancel();

        when(mobileWebhookVerifierPort.verifyAuthorizationHeader("Bearer valid")).thenReturn(true);
        when(subscriptionEventRepository.existsByProviderEventId(any())).thenReturn(false);
        when(userRepository.findById(userId)).thenReturn(Optional.of(user));
        when(subscriptionRepository.findByUserId(userId)).thenReturn(Optional.of(existing));

        useCase.execute(new ProcessRevenueCatWebhookCommand("Bearer valid", grantPayload));
        assertThat(existing.isActive()).isTrue();

        existing.cancel();
        useCase.execute(new ProcessRevenueCatWebhookCommand("Bearer valid", refundRevPayload));
        assertThat(existing.isActive()).isTrue();
        assertThat(existing.getStatus()).isEqualTo(SubscriptionStatus.ACTIVE);
        verify(eventPublisher, times(2)).publishEvent(any(SubscriptionActivatedEvent.class));
    }

    @Test
    @DisplayName("Should mark PAST_DUE and keep access active during BILLING_ISSUE grace period")
    void shouldKeepAccessDuringBillingIssueGracePeriod() {
        long graceMs = Instant.now().plus(5, ChronoUnit.DAYS).toEpochMilli();
        String payload = """
                {
                  "event": {
                    "id": "evt_billing_grace",
                    "type": "BILLING_ISSUE",
                    "app_user_id": "%s",
                    "store": "PLAY_STORE",
                    "original_transaction_id": "gpa_orig_1",
                    "grace_period_expiration_at_ms": %d
                  }
                }
                """.formatted(userId, graceMs);

        Subscription existing = Subscription.createPending(
                userId,
                SubscriptionProvider.GOOGLE_PLAY,
                "gpa_orig_1",
                SubscriptionPlan.PREMIUM
        );
        existing.activate(Instant.now().minus(1, ChronoUnit.HOURS));

        when(mobileWebhookVerifierPort.verifyAuthorizationHeader("Bearer valid")).thenReturn(true);
        when(subscriptionEventRepository.existsByProviderEventId("rc:evt_billing_grace")).thenReturn(false);
        when(userRepository.findById(userId)).thenReturn(Optional.of(user));
        when(subscriptionRepository.findByUserId(userId)).thenReturn(Optional.of(existing));

        useCase.execute(new ProcessRevenueCatWebhookCommand("Bearer valid", payload));

        assertThat(existing.getStatus()).isEqualTo(SubscriptionStatus.PAST_DUE);
        assertThat(existing.getGracePeriodExpiresAt()).isEqualTo(Instant.ofEpochMilli(graceMs));
        assertThat(existing.isInGracePeriod()).isTrue();
        assertThat(existing.isActive()).isTrue();
        assertThat(existing.isPremiumActive()).isTrue();
        verify(subscriptionRepository).save(existing);
    }

    @Test
    @DisplayName("Should mark PAST_DUE inactive on BILLING_ISSUE without future grace period")
    void shouldMarkPastDueInactiveWithoutGracePeriod() {
        String payload = """
                {
                  "event": {
                    "id": "evt_billing_no_grace",
                    "type": "BILLING_ISSUE",
                    "app_user_id": "%s",
                    "store": "PLAY_STORE",
                    "original_transaction_id": "gpa_orig_1"
                  }
                }
                """.formatted(userId);

        Subscription existing = Subscription.createPending(
                userId,
                SubscriptionProvider.GOOGLE_PLAY,
                "gpa_orig_1",
                SubscriptionPlan.PREMIUM
        );
        existing.activate(Instant.now().minus(1, ChronoUnit.DAYS));

        when(mobileWebhookVerifierPort.verifyAuthorizationHeader("Bearer valid")).thenReturn(true);
        when(subscriptionEventRepository.existsByProviderEventId("rc:evt_billing_no_grace")).thenReturn(false);
        when(userRepository.findById(userId)).thenReturn(Optional.of(user));
        when(subscriptionRepository.findByUserId(userId)).thenReturn(Optional.of(existing));

        useCase.execute(new ProcessRevenueCatWebhookCommand("Bearer valid", payload));

        assertThat(existing.getStatus()).isEqualTo(SubscriptionStatus.PAST_DUE);
        assertThat(existing.isInGracePeriod()).isFalse();
        assertThat(existing.isActive()).isFalse();
    }

    @Test
    @DisplayName("Should cancel immediately on CANCELLATION with CUSTOMER_SUPPORT reason")
    void shouldCancelImmediatelyForCustomerSupport() {
        long futureExpiresAtMs = Instant.now().plus(20, ChronoUnit.DAYS).toEpochMilli();
        String payload = """
                {
                  "event": {
                    "id": "evt_cancel_support",
                    "type": "CANCELLATION",
                    "cancel_reason": "CUSTOMER_SUPPORT",
                    "app_user_id": "%s",
                    "store": "APP_STORE",
                    "original_transaction_id": "orig_ios_tx_1",
                    "expiration_at_ms": %d
                  }
                }
                """.formatted(userId, futureExpiresAtMs);

        Subscription existing = Subscription.createPending(
                userId,
                SubscriptionProvider.APPLE_APP_STORE,
                "orig_ios_tx_1",
                SubscriptionPlan.PREMIUM
        );
        existing.activate(Instant.ofEpochMilli(futureExpiresAtMs));

        when(mobileWebhookVerifierPort.verifyAuthorizationHeader("Bearer valid")).thenReturn(true);
        when(subscriptionEventRepository.existsByProviderEventId("rc:evt_cancel_support")).thenReturn(false);
        when(userRepository.findById(userId)).thenReturn(Optional.of(user));
        when(subscriptionRepository.findByUserId(userId)).thenReturn(Optional.of(existing));

        useCase.execute(new ProcessRevenueCatWebhookCommand("Bearer valid", payload));

        assertThat(existing.getStatus()).isEqualTo(SubscriptionStatus.CANCELED);
        assertThat(existing.isWillRenew()).isFalse();
        assertThat(existing.isActive()).isFalse();
        verify(eventPublisher).publishEvent(any(SubscriptionCanceledEvent.class));
    }

    @Test
    @DisplayName("Should keep access and set willRenew=false on end-of-cycle CANCELLATION")
    void shouldKeepAccessUntilExpirationOnAutoRenewCancellation() {
        long futureExpiresAtMs = Instant.now().plus(20, ChronoUnit.DAYS).toEpochMilli();
        String payload = """
                {
                  "event": {
                    "id": "evt_cancel_cycle",
                    "type": "CANCELLATION",
                    "cancel_reason": "UNSUBSCRIBE",
                    "app_user_id": "%s",
                    "store": "APP_STORE",
                    "original_transaction_id": "orig_ios_tx_1",
                    "expiration_at_ms": %d
                  }
                }
                """.formatted(userId, futureExpiresAtMs);

        Subscription existing = Subscription.createPending(
                userId,
                SubscriptionProvider.APPLE_APP_STORE,
                "orig_ios_tx_1",
                SubscriptionPlan.PREMIUM
        );
        existing.activate(Instant.now().plus(10, ChronoUnit.DAYS));

        when(mobileWebhookVerifierPort.verifyAuthorizationHeader("Bearer valid")).thenReturn(true);
        when(subscriptionEventRepository.existsByProviderEventId("rc:evt_cancel_cycle")).thenReturn(false);
        when(userRepository.findById(userId)).thenReturn(Optional.of(user));
        when(subscriptionRepository.findByUserId(userId)).thenReturn(Optional.of(existing));

        useCase.execute(new ProcessRevenueCatWebhookCommand("Bearer valid", payload));

        assertThat(existing.getStatus()).isEqualTo(SubscriptionStatus.ACTIVE);
        assertThat(existing.isWillRenew()).isFalse();
        assertThat(existing.isActive()).isTrue();
        assertThat(existing.getExpiresAt()).isEqualTo(Instant.ofEpochMilli(futureExpiresAtMs));
        verify(eventPublisher, never()).publishEvent(any(SubscriptionCanceledEvent.class));
    }

    @Test
    @DisplayName("Should handle SUBSCRIPTION_PAUSED keeping access if future expiration else expiring")
    void shouldHandleSubscriptionPaused() {
        long futureMs = Instant.now().plus(12, ChronoUnit.DAYS).toEpochMilli();
        String futurePayload = """
                {
                  "event": {
                    "id": "evt_paused_future",
                    "type": "SUBSCRIPTION_PAUSED",
                    "app_user_id": "%s",
                    "store": "PLAY_STORE",
                    "original_transaction_id": "gpa_1",
                    "expiration_at_ms": %d
                  }
                }
                """.formatted(userId, futureMs);

        String pastPayload = """
                {
                  "event": {
                    "id": "evt_paused_past",
                    "type": "SUBSCRIPTION_PAUSED",
                    "app_user_id": "%s",
                    "store": "PLAY_STORE",
                    "original_transaction_id": "gpa_1",
                    "expiration_at_ms": %d
                  }
                }
                """.formatted(userId, Instant.now().minus(1, ChronoUnit.HOURS).toEpochMilli());

        Subscription existing = Subscription.createPending(
                userId,
                SubscriptionProvider.GOOGLE_PLAY,
                "gpa_1",
                SubscriptionPlan.PREMIUM
        );
        existing.activate(Instant.now().plus(10, ChronoUnit.DAYS));

        when(mobileWebhookVerifierPort.verifyAuthorizationHeader("Bearer valid")).thenReturn(true);
        when(subscriptionEventRepository.existsByProviderEventId(any())).thenReturn(false);
        when(userRepository.findById(userId)).thenReturn(Optional.of(user));
        when(subscriptionRepository.findByUserId(userId)).thenReturn(Optional.of(existing));

        useCase.execute(new ProcessRevenueCatWebhookCommand("Bearer valid", futurePayload));
        assertThat(existing.getStatus()).isEqualTo(SubscriptionStatus.ACTIVE);
        assertThat(existing.isWillRenew()).isFalse();
        assertThat(existing.getExpiresAt()).isEqualTo(Instant.ofEpochMilli(futureMs));

        useCase.execute(new ProcessRevenueCatWebhookCommand("Bearer valid", pastPayload));
        assertThat(existing.getStatus()).isEqualTo(SubscriptionStatus.EXPIRED);
        assertThat(existing.isActive()).isFalse();
        verify(eventPublisher).publishEvent(any(SubscriptionCanceledEvent.class));
    }

    @Test
    @DisplayName("Should TRANSFER subscription from source user to destination user and keep STRIPE safe")
    void shouldTransferSubscriptionAcrossUsers() {
        UUID sourceId = UUID.randomUUID();
        UUID stripeSourceId = UUID.randomUUID();
        UUID destId = UUID.randomUUID();
        Instant expiresAt = Instant.ofEpochMilli(Instant.now().plus(25, ChronoUnit.DAYS).toEpochMilli());

        Subscription sourceSub = Subscription.createPending(
                sourceId,
                SubscriptionProvider.APPLE_APP_STORE,
                "orig_ios_tx_transfer",
                SubscriptionPlan.PREMIUM
        );
        sourceSub.updateIapMetadata("studywithus_pro_annual", "premium",
                SubscriptionBillingPeriod.ANNUAL, SubscriptionEnvironment.PRODUCTION,
                "https://apps.apple.com/account/subscriptions", Instant.now().minus(1, ChronoUnit.HOURS));
        sourceSub.activate(expiresAt);

        Subscription stripeSub = Subscription.createPending(
                stripeSourceId,
                SubscriptionProvider.STRIPE,
                "cs_stripe_keep",
                SubscriptionPlan.PREMIUM
        );
        stripeSub.activate(expiresAt);

        String payload = """
                {
                  "event": {
                    "id": "evt_transfer_1",
                    "type": "TRANSFER",
                    "transferred_from": ["%s", "%s"],
                    "transferred_to": ["%s"]
                  }
                }
                """.formatted(sourceId, stripeSourceId, destId);

        when(mobileWebhookVerifierPort.verifyAuthorizationHeader("Bearer valid")).thenReturn(true);
        when(subscriptionEventRepository.existsByProviderEventId("rc:evt_transfer_1")).thenReturn(false);
        when(userRepository.findById(sourceId)).thenReturn(Optional.of(User.builder().id(sourceId).build()));
        when(userRepository.findById(stripeSourceId)).thenReturn(Optional.of(User.builder().id(stripeSourceId).build()));
        when(userRepository.findById(destId)).thenReturn(Optional.of(User.builder().id(destId).build()));
        when(subscriptionRepository.findByUserId(sourceId)).thenReturn(Optional.of(sourceSub));
        when(subscriptionRepository.findByUserId(stripeSourceId)).thenReturn(Optional.of(stripeSub));
        when(subscriptionRepository.findByUserId(destId)).thenReturn(Optional.empty());
        when(subscriptionRepository.save(any(Subscription.class))).thenAnswer(inv -> inv.getArgument(0));

        useCase.execute(new ProcessRevenueCatWebhookCommand("Bearer valid", payload));

        assertThat(sourceSub.getStatus()).isEqualTo(SubscriptionStatus.EXPIRED);
        assertThat(sourceSub.isActive()).isFalse();
        assertThat(stripeSub.getStatus()).isEqualTo(SubscriptionStatus.ACTIVE);
        assertThat(stripeSub.isActive()).isTrue();

        ArgumentCaptor<Subscription> savedCaptor = ArgumentCaptor.forClass(Subscription.class);
        verify(subscriptionRepository, times(2)).save(savedCaptor.capture());
        Subscription destSaved = savedCaptor.getAllValues().stream()
                .filter(s -> destId.equals(s.getUserId()))
                .findFirst()
                .orElseThrow();
        assertThat(destSaved.getProvider()).isEqualTo(SubscriptionProvider.APPLE_APP_STORE);
        assertThat(destSaved.getExternalId()).isEqualTo("orig_ios_tx_transfer");
        assertThat(destSaved.getProductId()).isEqualTo("studywithus_pro_annual");
        assertThat(destSaved.getBillingPeriod()).isEqualTo(SubscriptionBillingPeriod.ANNUAL);
        assertThat(destSaved.getExpiresAt()).isEqualTo(expiresAt);
        assertThat(destSaved.isActive()).isTrue();

        verify(eventPublisher).publishEvent(any(SubscriptionCanceledEvent.class));
        verify(eventPublisher).publishEvent(any(SubscriptionActivatedEvent.class));
    }

    @Test
    @DisplayName("Should ignore events whose entitlement_ids do not match configured entitlement")
    void shouldFilterMismatchedEntitlement() {
        String payload = """
                {
                  "event": {
                    "id": "evt_wrong_ent",
                    "type": "INITIAL_PURCHASE",
                    "app_user_id": "%s",
                    "store": "APP_STORE",
                    "entitlement_ids": ["other_tier"]
                  }
                }
                """.formatted(userId);

        when(mobileWebhookVerifierPort.verifyAuthorizationHeader("Bearer valid")).thenReturn(true);
        when(subscriptionEventRepository.existsByProviderEventId("rc:evt_wrong_ent")).thenReturn(false);
        when(userRepository.findById(userId)).thenReturn(Optional.of(user));
        when(subscriptionRepository.findByUserId(userId)).thenReturn(Optional.empty());

        useCase.execute(new ProcessRevenueCatWebhookCommand("Bearer valid", payload));

        verify(subscriptionEventRecorder).recordIfAbsent(eq(null), eq("rc:evt_wrong_ent"), eq("INITIAL_PURCHASE"), eq(payload));
        verify(subscriptionRepository, never()).save(any());
        verify(eventPublisher, never()).publishEvent(any());
    }

    @Test
    @DisplayName("Should ignore SANDBOX events when allowSandbox is false")
    void shouldFilterSandboxWhenDisabled() {
        ReflectionTestUtils.setField(useCase, "allowSandbox", false);
        String payload = """
                {
                  "event": {
                    "id": "evt_sandbox_1",
                    "type": "INITIAL_PURCHASE",
                    "environment": "SANDBOX",
                    "app_user_id": "%s",
                    "store": "APP_STORE"
                  }
                }
                """.formatted(userId);

        when(mobileWebhookVerifierPort.verifyAuthorizationHeader("Bearer valid")).thenReturn(true);
        when(subscriptionEventRepository.existsByProviderEventId("rc:evt_sandbox_1")).thenReturn(false);

        useCase.execute(new ProcessRevenueCatWebhookCommand("Bearer valid", payload));

        verify(subscriptionEventRecorder).recordIfAbsent(eq(null), eq("rc:evt_sandbox_1"), eq("INITIAL_PURCHASE"), eq(payload));
        verify(subscriptionRepository, never()).save(any());
        verify(eventPublisher, never()).publishEvent(any());
    }

    @Test
    @DisplayName("Should protect active GOOGLE_PLAY or STRIPE subscription from old APP_STORE expiration")
    void shouldProtectCrossPlatformSubscriptionOnNegativeEvent() {
        String payload = """
                {
                  "event": {
                    "id": "evt_old_apple_exp",
                    "type": "EXPIRATION",
                    "app_user_id": "%s",
                    "store": "APP_STORE",
                    "original_transaction_id": "old_ios_tx"
                  }
                }
                """.formatted(userId);

        Subscription activePlay = Subscription.createPending(
                userId,
                SubscriptionProvider.GOOGLE_PLAY,
                "gpa_active",
                SubscriptionPlan.PREMIUM
        );
        activePlay.activate(Instant.now().plus(20, ChronoUnit.DAYS));

        when(mobileWebhookVerifierPort.verifyAuthorizationHeader("Bearer valid")).thenReturn(true);
        when(subscriptionEventRepository.existsByProviderEventId("rc:evt_old_apple_exp")).thenReturn(false);
        when(userRepository.findById(userId)).thenReturn(Optional.of(user));
        when(subscriptionRepository.findByUserId(userId)).thenReturn(Optional.of(activePlay));

        useCase.execute(new ProcessRevenueCatWebhookCommand("Bearer valid", payload));

        assertThat(activePlay.getStatus()).isEqualTo(SubscriptionStatus.ACTIVE);
        assertThat(activePlay.isActive()).isTrue();
        verify(subscriptionRepository, never()).save(any());
        verify(eventPublisher, never()).publishEvent(any());
    }

    @Test
    @DisplayName("Should ignore out-of-order negative event with older event_timestamp_ms")
    void shouldIgnoreOutOfOrderNegativeEvent() {
        Instant newerEventAt = Instant.now();
        long olderEventMs = newerEventAt.minus(10, ChronoUnit.MINUTES).toEpochMilli();
        String payload = """
                {
                  "event": {
                    "id": "evt_ooo_exp",
                    "type": "EXPIRATION",
                    "app_user_id": "%s",
                    "store": "APP_STORE",
                    "event_timestamp_ms": %d
                  }
                }
                """.formatted(userId, olderEventMs);

        Subscription existing = Subscription.createPending(
                userId,
                SubscriptionProvider.APPLE_APP_STORE,
                "orig_ios_1",
                SubscriptionPlan.PREMIUM
        );
        existing.setLastEventAt(newerEventAt);
        existing.activate(Instant.now().plus(30, ChronoUnit.DAYS));

        when(mobileWebhookVerifierPort.verifyAuthorizationHeader("Bearer valid")).thenReturn(true);
        when(subscriptionEventRepository.existsByProviderEventId("rc:evt_ooo_exp")).thenReturn(false);
        when(userRepository.findById(userId)).thenReturn(Optional.of(user));
        when(subscriptionRepository.findByUserId(userId)).thenReturn(Optional.of(existing));

        useCase.execute(new ProcessRevenueCatWebhookCommand("Bearer valid", payload));

        assertThat(existing.getStatus()).isEqualTo(SubscriptionStatus.ACTIVE);
        assertThat(existing.isActive()).isTrue();
        verify(subscriptionRepository, never()).save(any());
        verify(eventPublisher, never()).publishEvent(any());
    }

    @Test
    @DisplayName("Should record TEST event without creating subscription")
    void shouldHandleTestEvent() {
        String payload = """
                {
                  "event": {
                    "id": "evt_test_1",
                    "type": "TEST"
                  }
                }
                """;

        when(mobileWebhookVerifierPort.verifyAuthorizationHeader("Bearer valid")).thenReturn(true);
        when(subscriptionEventRepository.existsByProviderEventId("rc:evt_test_1")).thenReturn(false);

        useCase.execute(new ProcessRevenueCatWebhookCommand("Bearer valid", payload));

        verify(subscriptionEventRecorder).recordIfAbsent(null, "rc:evt_test_1", "TEST", payload);
        verify(subscriptionRepository, never()).save(any(Subscription.class));
        verify(eventPublisher, never()).publishEvent(any());
    }

    @Test
    @DisplayName("Should ignore duplicate RevenueCat event (idempotency)")
    void shouldIgnoreDuplicateEvent() {
        String payload = """
                {
                  "event": {
                    "id": "evt_dup_1",
                    "type": "INITIAL_PURCHASE",
                    "app_user_id": "%s"
                  }
                }
                """.formatted(userId);

        when(mobileWebhookVerifierPort.verifyAuthorizationHeader("Bearer valid")).thenReturn(true);
        when(subscriptionEventRepository.existsByProviderEventId("rc:evt_dup_1")).thenReturn(true);

        useCase.execute(new ProcessRevenueCatWebhookCommand("Bearer valid", payload));

        verify(subscriptionEventRecorder, never()).recordIfAbsent(any(), any(), any(), any());
        verify(subscriptionRepository, never()).save(any(Subscription.class));
    }

    @Test
    @DisplayName("Should throw UNAUTHORIZED when authorization header is invalid")
    void shouldThrowUnauthorizedOnInvalidSignature() {
        when(mobileWebhookVerifierPort.verifyAuthorizationHeader("Bearer bad")).thenReturn(false);

        assertThatThrownBy(() -> useCase.execute(new ProcessRevenueCatWebhookCommand("Bearer bad", "{}")))
                .isInstanceOf(DomainException.class)
                .satisfies(ex -> {
                    DomainException de = (DomainException) ex;
                    assertThat(de.getStatus()).isEqualTo(HttpStatus.UNAUTHORIZED);
                    assertThat(de.getCode()).isEqualTo("INVALID_WEBHOOK_SIGNATURE");
                });
    }

    @Test
    @DisplayName("Should throw BAD_REQUEST for malformed JSON, missing event object, or missing event id")
    void shouldThrowBadRequestForInvalidPayloads() {
        when(mobileWebhookVerifierPort.verifyAuthorizationHeader("Bearer valid")).thenReturn(true);

        assertThatThrownBy(() -> useCase.execute(new ProcessRevenueCatWebhookCommand("Bearer valid", "{not-json")))
                .isInstanceOf(DomainException.class)
                .satisfies(ex -> {
                    DomainException de = (DomainException) ex;
                    assertThat(de.getStatus()).isEqualTo(HttpStatus.BAD_REQUEST);
                    assertThat(de.getCode()).isEqualTo("INVALID_PAYLOAD");
                });

        assertThatThrownBy(() -> useCase.execute(new ProcessRevenueCatWebhookCommand("Bearer valid", "{}")))
                .isInstanceOf(DomainException.class)
                .satisfies(ex -> {
                    DomainException de = (DomainException) ex;
                    assertThat(de.getStatus()).isEqualTo(HttpStatus.BAD_REQUEST);
                    assertThat(de.getCode()).isEqualTo("INVALID_PAYLOAD");
                });

        assertThatThrownBy(() -> useCase.execute(new ProcessRevenueCatWebhookCommand(
                "Bearer valid",
                "{\"event\": {\"type\": \"INITIAL_PURCHASE\"}}"
        )))
                .isInstanceOf(DomainException.class)
                .satisfies(ex -> {
                    DomainException de = (DomainException) ex;
                    assertThat(de.getStatus()).isEqualTo(HttpStatus.BAD_REQUEST);
                    assertThat(de.getCode()).isEqualTo("MISSING_EVENT_ID");
                });
    }

    @Test
    @DisplayName("Should record event and skip gracefully when user UUID is unknown")
    void shouldHandleUnknownUserGracefully() {
        UUID unknownUserId = UUID.randomUUID();
        String payload = """
                {
                  "event": {
                    "id": "evt_unknown_user",
                    "type": "INITIAL_PURCHASE",
                    "app_user_id": "%s",
                    "store": "APP_STORE"
                  }
                }
                """.formatted(unknownUserId);

        when(mobileWebhookVerifierPort.verifyAuthorizationHeader("Bearer valid")).thenReturn(true);
        when(subscriptionEventRepository.existsByProviderEventId("rc:evt_unknown_user")).thenReturn(false);
        when(userRepository.findById(unknownUserId)).thenReturn(Optional.empty());

        useCase.execute(new ProcessRevenueCatWebhookCommand("Bearer valid", payload));

        verify(subscriptionEventRecorder).recordIfAbsent(null, "rc:evt_unknown_user", "INITIAL_PURCHASE", payload);
        verify(subscriptionRepository, never()).save(any(Subscription.class));
        verify(eventPublisher, never()).publishEvent(any());
    }
}

package com.studywithus.subscription.application;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.studywithus.identity.domain.User;
import com.studywithus.identity.domain.UserRepository;
import com.studywithus.shared.domain.DomainException;
import com.studywithus.subscription.domain.MobileWebhookVerifierPort;
import com.studywithus.subscription.domain.Subscription;
import com.studywithus.subscription.domain.SubscriptionActivatedEvent;
import com.studywithus.subscription.domain.SubscriptionCanceledEvent;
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

import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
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

        useCase.execute(new ProcessRevenueCatWebhookCommand("Bearer valid", payload));

        ArgumentCaptor<Subscription> subCaptor = ArgumentCaptor.forClass(Subscription.class);
        verify(subscriptionRepository, times(2)).save(subCaptor.capture());
        Subscription activated = subCaptor.getValue();

        assertThat(activated.getUserId()).isEqualTo(userId);
        assertThat(activated.getProvider()).isEqualTo(SubscriptionProvider.APPLE_APP_STORE);
        assertThat(activated.getExternalId()).isEqualTo("orig_ios_tx_1");
        assertThat(activated.getPlan()).isEqualTo(SubscriptionPlan.PREMIUM);
        assertThat(activated.getStatus()).isEqualTo(SubscriptionStatus.ACTIVE);
        assertThat(activated.getExpiresAt()).isEqualTo(Instant.ofEpochMilli(expiresAtMs));
        assertThat(activated.isActive()).isTrue();

        ArgumentCaptor<SubscriptionEvent> eventCaptor = ArgumentCaptor.forClass(SubscriptionEvent.class);
        verify(subscriptionEventRepository).save(eventCaptor.capture());
        assertThat(eventCaptor.getValue().getProviderEventId()).isEqualTo("rc:evt_ios_1");
        assertThat(eventCaptor.getValue().getSubscriptionId()).isEqualTo(activated.getId());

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
    @DisplayName("Should renew active subscription and publish activated event on RENEWAL")
    void shouldRenewSubscription() {
        long newExpiresAtMs = Instant.now().plus(60, ChronoUnit.DAYS).toEpochMilli();
        String payload = """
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
                """.formatted(userId, newExpiresAtMs);

        Subscription existing = Subscription.createPending(
                userId,
                SubscriptionProvider.APPLE_APP_STORE,
                "orig_ios_tx_1",
                SubscriptionPlan.PREMIUM
        );
        existing.activate(Instant.now().plus(5, ChronoUnit.DAYS));

        when(mobileWebhookVerifierPort.verifyAuthorizationHeader("Bearer valid")).thenReturn(true);
        when(subscriptionEventRepository.existsByProviderEventId("rc:evt_renew_1")).thenReturn(false);
        when(userRepository.findById(userId)).thenReturn(Optional.of(user));
        when(subscriptionRepository.findByUserId(userId)).thenReturn(Optional.of(existing));

        useCase.execute(new ProcessRevenueCatWebhookCommand("Bearer valid", payload));

        assertThat(existing.getStatus()).isEqualTo(SubscriptionStatus.ACTIVE);
        assertThat(existing.getExpiresAt()).isEqualTo(Instant.ofEpochMilli(newExpiresAtMs));
        verify(subscriptionRepository).save(existing);
        verify(eventPublisher).publishEvent(any(SubscriptionActivatedEvent.class));
    }

    @Test
    @DisplayName("Should mark subscription PAST_DUE on BILLING_ISSUE")
    void shouldMarkPastDueOnBillingIssue() {
        String payload = """
                {
                  "event": {
                    "id": "evt_billing_1",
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
        existing.activate(Instant.now().plus(10, ChronoUnit.DAYS));

        when(mobileWebhookVerifierPort.verifyAuthorizationHeader("Bearer valid")).thenReturn(true);
        when(subscriptionEventRepository.existsByProviderEventId("rc:evt_billing_1")).thenReturn(false);
        when(userRepository.findById(userId)).thenReturn(Optional.of(user));
        when(subscriptionRepository.findByUserId(userId)).thenReturn(Optional.of(existing));

        useCase.execute(new ProcessRevenueCatWebhookCommand("Bearer valid", payload));

        assertThat(existing.getStatus()).isEqualTo(SubscriptionStatus.PAST_DUE);
        assertThat(existing.isActive()).isFalse();
        verify(subscriptionRepository).save(existing);
        verify(eventPublisher, never()).publishEvent(any());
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
        assertThat(existing.isActive()).isFalse();
        verify(subscriptionRepository).save(existing);
        verify(eventPublisher).publishEvent(any(SubscriptionCanceledEvent.class));
    }

    @Test
    @DisplayName("Should keep access until expiration on end-of-cycle CANCELLATION")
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
        assertThat(existing.isActive()).isTrue();
        assertThat(existing.getExpiresAt()).isEqualTo(Instant.ofEpochMilli(futureExpiresAtMs));
        verify(subscriptionRepository).save(existing);
        verify(eventPublisher, never()).publishEvent(any(SubscriptionCanceledEvent.class));
    }

    @Test
    @DisplayName("Should expire subscription and publish canceled event on EXPIRATION")
    void shouldExpireSubscription() {
        String payload = """
                {
                  "event": {
                    "id": "evt_expire_1",
                    "type": "EXPIRATION",
                    "app_user_id": "%s",
                    "store": "APP_STORE",
                    "original_transaction_id": "orig_ios_tx_1"
                  }
                }
                """.formatted(userId);

        Subscription existing = Subscription.createPending(
                userId,
                SubscriptionProvider.APPLE_APP_STORE,
                "orig_ios_tx_1",
                SubscriptionPlan.PREMIUM
        );
        existing.activate(Instant.now().minus(1, ChronoUnit.HOURS));

        when(mobileWebhookVerifierPort.verifyAuthorizationHeader("Bearer valid")).thenReturn(true);
        when(subscriptionEventRepository.existsByProviderEventId("rc:evt_expire_1")).thenReturn(false);
        when(userRepository.findById(userId)).thenReturn(Optional.of(user));
        when(subscriptionRepository.findByUserId(userId)).thenReturn(Optional.of(existing));

        useCase.execute(new ProcessRevenueCatWebhookCommand("Bearer valid", payload));

        assertThat(existing.getStatus()).isEqualTo(SubscriptionStatus.EXPIRED);
        assertThat(existing.isActive()).isFalse();
        verify(subscriptionRepository).save(existing);
        verify(eventPublisher).publishEvent(any(SubscriptionCanceledEvent.class));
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

        ArgumentCaptor<SubscriptionEvent> eventCaptor = ArgumentCaptor.forClass(SubscriptionEvent.class);
        verify(subscriptionEventRepository).save(eventCaptor.capture());
        assertThat(eventCaptor.getValue().getSubscriptionId()).isNull();
        assertThat(eventCaptor.getValue().getEventType()).isEqualTo("TEST");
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

        verify(subscriptionEventRepository, never()).save(any(SubscriptionEvent.class));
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

        ArgumentCaptor<SubscriptionEvent> eventCaptor = ArgumentCaptor.forClass(SubscriptionEvent.class);
        verify(subscriptionEventRepository).save(eventCaptor.capture());
        assertThat(eventCaptor.getValue().getSubscriptionId()).isNull();
        verify(subscriptionRepository, never()).save(any(Subscription.class));
        verify(eventPublisher, never()).publishEvent(any());
    }
}
